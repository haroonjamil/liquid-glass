// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import type { Shape } from "../src/protocol";
import type { RenderClient } from "../src/render/client";
import { createGlassScene, primeEngineModules } from "../src/scene/scene";

/** Which canvases a surface has on iOS: one for its glass and one for its shadow. */

let restore: (() => void)[] = [];
beforeEach(() => {
  const scroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollTo");
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: vi.fn(), configurable: true });
  restore = [() => scroll && Object.defineProperty(HTMLElement.prototype, "scrollTo", scroll)];
});
afterEach(() => {
  for (const undo of restore) undo();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const shape = (x: number): Shape => ({
  role: "body",
  rect: { x, y: 0, width: 200, height: 100 },
  radii: [30, 30, 30, 30],
  lift: 0,
  magnify: 1,
  alpha: 1,
  merge: 0,
  tint: null,
  light: 0,
});

async function setup(ios: boolean) {
  if (ios) {
    vi.stubGlobal("GestureEvent", Event);
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
  }
  let now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  let queued: FrameRequestCallback[] = [];
  vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((run) => queued.push(run));
  vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => {});
  for (const side of ["clientWidth", "scrollWidth", "clientHeight", "scrollHeight"] as const)
    vi.spyOn(document.documentElement, side, "get").mockReturnValue(1000);
  const bar = document.body.appendChild(document.createElement("div"));
  Object.defineProperties(bar, { offsetWidth: { value: 200 }, offsetHeight: { value: 100 } });
  bar.getBoundingClientRect = () => new DOMRect(100, 400, 200, 100);
  const frames: Parameters<RenderClient["frame"]>[0][] = [];
  const calls: string[] = [];
  let present!: Parameters<RenderClient["onPresented"]>[0];
  let draw!: () => void;
  primeEngineModules(
    (options) => {
      draw = () => options.onReady();
      return {
        attach: (_id, _canvas, cast) => calls.push(`attach ${cast ? "cast" : "glass"}`),
        detach() {},
        display() {},
        frame: (update) => frames.push(update),
        prepare() {},
        inFlight: () => 0,
        onPresented(listener) {
          present = listener;
          return () => {};
        },
        onBackdrop: () => () => {},
        dispose() {},
      };
    },
    () => ({
      scrollDeltas: () => new Float32Array(0),
      scrolledFrom: () => false,
      invalidate() {},
      flush() {},
      destroy() {},
      addSource: () => () => {},
      scrollerOf: () => null,
      settled: () => true,
    }),
  );
  const scene = createGlassScene();
  const handle = scene.addSurface(bar, { overhang: 70 });
  await Promise.resolve();
  const canvases = () => [...bar.querySelectorAll<HTMLCanvasElement>("[data-lg-canvas]")];
  return {
    bar,
    scene,
    handle,
    calls,
    canvases,
    last: () => frames.at(-1)!.surfaces[0]!,
    draw: (passed = 17) => {
      now += passed;
      draw();
    },
    /** The page is given the pictures of the last frame, and shows them. */
    deliver() {
      const { sequence, surfaces, viewport } = frames.at(-1)!;
      const [canvas] = canvases();
      for (const { bleed, size } of surfaces) {
        canvas!.width = Math.ceil((size.width + bleed[1] + bleed[3]) * viewport.dpr);
        canvas!.height = Math.ceil((size.height + bleed[0] + bleed[2]) * viewport.dpr);
      }
      present(sequence, now);
    },
    /** The display's next refreshes. */
    refresh() {
      for (let i = 0; i < 4; i += 1) {
        const batch = queued;
        queued = [];
        now += 17;
        for (const run of batch) run(now);
      }
    },
  };
}

test("on iOS the shadow lies on a canvas of its own under a snug one", async () => {
  const { bar, scene, calls, canvases, last } = await setup(true);
  expect(calls).toEqual(["attach glass", "attach cast"]);
  const [glass, shadow] = canvases();
  // Whoever looks for the surface's canvas finds the glass.
  expect(bar.firstElementChild).toBe(glass);
  expect(shadow!.style.zIndex).toBe("-2");
  const { bleed, cast } = last();
  expect(Math.max(...bleed)).toBeLessThanOrEqual(30);
  expect(Math.min(...cast!)).toBeGreaterThan(70);
  expect(parseFloat(shadow!.style.width)).toBeGreaterThan(parseFloat(glass!.style.width));
  scene.destroy();
  expect(canvases()).toEqual([]);
});

test("elsewhere a surface has one canvas with room for everything", async () => {
  const { scene, calls, last, canvases } = await setup(false);
  expect(calls).toEqual(["attach glass"]);
  expect(canvases()).toHaveLength(1);
  expect(last().cast).toBeUndefined();
  expect(Math.min(...last().bleed)).toBeGreaterThan(70);
  scene.destroy();
});

test("glass pulled out of its canvas gets room in that frame, and gives it back once it rests", async () => {
  const { scene, handle, calls, canvases, last, draw, deliver, refresh } = await setup(true);
  deliver();
  refresh();
  const [canvas] = canvases();
  const width = () => parseFloat(canvas!.style.width);
  const wide = ({ bleed }: ReturnType<typeof last>) => 200 + bleed[1] + bleed[3];
  const snug = last().bleed;
  expect(width()).toBe(wide(last()));
  handle.setShapes([shape(40)]);
  draw();
  expect(last().bleed[1]).toBeGreaterThan(70);
  // The box waits for the picture of its size, and changes in the same task as that is shown.
  expect(width()).toBe(200 + snug[1] + snug[3]);
  deliver();
  expect(width()).toBe(wide(last()));
  // Back in its place it keeps its room for a while.
  handle.setShapes([shape(0)]);
  draw();
  expect(last().bleed[1]).toBeGreaterThan(70);
  draw(1200);
  expect(last().bleed).toEqual(snug);
  deliver();
  expect(width()).toBe(200 + snug[1] + snug[3]);
  // All on the canvases it started with.
  expect(calls).toEqual(["attach glass", "attach cast"]);
  scene.destroy();
});

test("glass another part draws for a while goes and comes back with the picture that does so", async () => {
  const { bar, scene, canvases, last, draw, deliver, refresh } = await setup(true);
  deliver();
  refresh();
  const shown = () => canvases().map((canvas) => canvas.style.display !== "none");
  expect(shown()).toEqual([true, true]);
  bar.setAttribute("data-lg-hidden", "");
  draw();
  // The frame that has the other glass is on its way: until then nothing changes.
  expect(last()).toBeUndefined();
  expect(shown()).toEqual([true, true]);
  deliver();
  expect(shown()).toEqual([false, false]);
  draw();
  bar.removeAttribute("data-lg-hidden");
  draw();
  // What is on the canvas is from before.
  expect(last()).toBeDefined();
  expect(shown()).toEqual([false, false]);
  deliver();
  expect(shown()).toEqual([true, true]);
  // Turned back before the picture without it came, it was never away.
  bar.setAttribute("data-lg-hidden", "");
  draw();
  bar.removeAttribute("data-lg-hidden");
  draw();
  deliver();
  expect(shown()).toEqual([true, true]);
  scene.destroy();
});
