// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import type { Shape } from "../src/protocol";
import type { RenderClient } from "../src/render/client";
import { createGlassScene, primeEngineModules } from "../src/scene/scene";

/** Which canvases a surface has on iOS: one for its shadow, and one with more room when needed. */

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
        attach: (_id, _canvas, as) => calls.push(`attach ${as ?? "glass"}`),
        swapped: () => calls.push("swapped"),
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
    /** The worker's pictures of the last frame reach the page. */
    deliver() {
      for (const canvas of canvases()) canvas.width = 500;
      present(frames.at(-1)!.sequence, now);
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

test("glass pulled out of its canvas gets a roomy one, and a snug one back once it rests", async () => {
  const { scene, handle, calls, canvases, last, draw, deliver } = await setup(true);
  deliver();
  const [first] = canvases();
  const snug = last().bleed;
  calls.length = 0;
  handle.setShapes([shape(40)]);
  draw();
  expect(calls).toEqual(["attach next"]);
  // Both are drawn, the old one is on screen.
  expect(last().was).toEqual(snug);
  expect(last().bleed[1]).toBeGreaterThan(70);
  const [shown, next] = canvases();
  expect(shown).toBe(first);
  expect(shown!.style.opacity).toBe("");
  expect(next!.style.opacity).toBe("0");
  // The size of the canvas on screen never changes for it.
  expect(parseFloat(shown!.style.width)).toBe(200 + snug[1] + snug[3]);
  deliver();
  expect(calls).toEqual(["attach next", "swapped"]);
  expect(canvases()).toHaveLength(2);
  expect(canvases()[0]).toBe(next);
  expect(next!.style.opacity).toBe("");
  draw();
  expect(last().was).toBeUndefined();
  // Back in its place: it keeps its room for a while, then lets it go the same way.
  handle.setShapes([shape(0)]);
  draw();
  expect(calls).toHaveLength(2);
  draw(1200);
  expect(calls.at(-1)).toBe("attach next");
  expect(last().bleed).toEqual(snug);
  deliver();
  expect(calls.at(-1)).toBe("swapped");
  expect(parseFloat(canvases()[0]!.style.width)).toBe(200 + snug[1] + snug[3]);
  scene.destroy();
});
