import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import type { Material, Shape, SurfaceFrame } from "../src/protocol";
import { Renderer } from "../src/render/renderer";
import { recordingGl } from "./gl-stub";

/** What the page is given to show on iOS, and when glass under other glass redraws it. */

const material = (frost: number): Material => ({
  kind: "regular",
  appearance: "light",
  frost,
  bezel: 12,
  pull: 0.3,
  falloff: 2,
  dispersion: 0.2,
  sharp: 0.3,
  rimSharp: 0.2,
  lift: 0.1,
  gain: 1,
  curve: 0.1,
  saturation: 1.2,
  shine: 0.5,
  sheen: 0.3,
  hairline: 0.4,
  hairlineCap: 0.5,
  tint: null,
  dim: 0,
  shadow: null,
});

const body = (width: number, height: number, light = 0): Shape[] => [
  {
    role: "body",
    rect: { x: 0, y: 0, width, height },
    radii: [12, 12, 12, 12],
    lift: 0,
    magnify: 1,
    alpha: 1,
    merge: 0,
    tint: null,
    light,
  },
];

let now = 1000;
beforeEach(() => {
  now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
});
afterEach(() => vi.restoreAllMocks());

function setup(ids: number[], ios = true) {
  const copied: string[] = [];
  let taken = 0;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const canvas = {
    width: 256,
    height: 256,
    transferToImageBitmap: () => {
      taken += 1;
      return { width: canvas.width, height: canvas.height, close() {} };
    },
  } as unknown as OffscreenCanvas;
  const renderer = new Renderer(canvas, recordingGl().gl, ios);
  for (const id of ids) {
    const context = {
      globalCompositeOperation: "",
      clearRect() {},
      drawImage: () => copied.push(`${id}`),
    };
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const own = { width: 1, height: 1, getContext: () => context } as unknown as OffscreenCanvas;
    renderer.attach(id, ios ? null : own);
  }
  let sequence = 0;
  /** Draws a frame and says what it leaves for the page to show. */
  const render = (surfaces: SurfaceFrame[], scrolled = 0) => {
    sequence += 1;
    copied.length = taken = 0;
    const { held } = renderer.render({
      type: "frame",
      sequence,
      time: now,
      viewport: { width: 400, height: 800, dpr: 3 },
      scroll: Float32Array.of(0, 0, scrolled),
      surfaces,
      offscreen: [],
    });
    const pictures = renderer.takePictures();
    const parts = pictures.flatMap((picture) => picture.parts);
    const shown = parts.map(
      (part) =>
        `${part.surface}${part.cast ? " shadow" : ""} ${part.canvasWidth}x${part.canvasHeight}`,
    );
    const drawn = parts.map((part) => `${part.surface}`).sort();
    return { pictures, parts, shown, drawn, held, copied: [...copied], taken };
  };
  return { render, renderer };
}

/** A page whose content ends behind the glass, so that glass moving over it changes. */
function showPage(renderer: Renderer) {
  renderer.display({
    reset: false,
    scrollers: [],
    clips: [],
    upsert: [
      {
        kind: "box",
        key: 1,
        owner: 0,
        order: 1,
        scroller: 0,
        clip: 0,
        opacity: 1,
        rect: { x: 0, y: 0, width: 180, height: 220 },
        radii: [0, 0, 0, 0],
        fill: [1, 0, 0, 1],
        border: [0, 0, 0, 0],
        borderColor: [0, 0, 0, 0],
        shadows: [],
      },
    ],
    remove: [],
    bitmaps: [],
    releaseBitmaps: [],
    backdrop: [1, 1, 1, 1],
  });
}

const surface = (
  id: number,
  [x, y, width, height]: readonly [number, number, number, number],
  { frost = 0, light = 0, rank = id }: { frost?: number; light?: number; rank?: number } = {},
): SurfaceFrame => ({
  id,
  rank,
  screen: { x, y, width, height },
  size: { width, height },
  opacity: 1,
  bleed: [20, 20, 20, 20],
  labelsInGlass: false,
  material: materials[frost] ?? (materials[frost] = material(frost)),
  shapes: body(width, height, light),
});
const materials: Record<number, Material> = {};

test("on iOS a frame is one picture, with a place in it for every canvas", () => {
  const { render, renderer } = setup([1, 2, 3]);
  const frame = [
    surface(1, [20, 20, 40, 30]),
    surface(2, [90, 20, 40, 30]),
    surface(3, [40, 300, 300, 200]),
  ];
  const { pictures, parts, shown, taken } = render(frame);
  // (300 + 40) x (200 + 40) CSS px at 3x: exactly its own size, so nothing is scaled.
  expect(shown.sort()).toEqual(["1 240x210", "2 240x210", "3 1020x720"]);
  expect(pictures).toHaveLength(1);
  expect(taken).toBe(1);
  const { bitmap } = pictures[0]!;
  for (const [index, a] of parts.entries()) {
    expect(a.x + a.width).toBeLessThanOrEqual(bitmap.width);
    expect(a.y + a.height).toBeLessThanOrEqual(bitmap.height);
    for (const b of parts.slice(index + 1)) {
      const apart =
        a.x + a.width <= b.x ||
        b.x + b.width <= a.x ||
        a.y + a.height <= b.y ||
        b.y + b.height <= a.y;
      expect(apart).toBe(true);
    }
  }
  // What one frame drew is not shown with the next, and nothing new is no picture at all.
  expect(renderer.takePictures()).toEqual([]);
  expect(render(frame)).toMatchObject({ pictures: [], taken: 0 });
});

test("elsewhere the worker shows what it draws itself", () => {
  const { render } = setup([1], false);
  const { copied, pictures } = render([surface(1, [40, 300, 300, 200])]);
  expect(copied).toEqual(["1"]);
  expect(pictures).toEqual([]);
});

test("a frosted panel waits with changes under it that its blur hides, and no others", () => {
  const { render, renderer } = setup([1, 2, 3]);
  showPage(renderer);
  const frame = ({ light = 0, x = 150, panel = 0 }) => [
    surface(1, [x, 100, 60, 40], { light }),
    surface(2, [20, 120, 360, 200], { frost: 8, light: panel }),
    surface(3, [100, 150, 200, 100], { frost: 8 }),
  ];
  expect(render(frame({})).drawn).toEqual(["1", "2", "3"]);
  let light = 0;
  for (let i = 0; i < 24; i += 1) {
    now += 1000 / 120;
    light += 0.01;
    const { drawn, held } = render(frame({ light }));
    // Only the button under them, on every frame.
    expect(drawn).toEqual(["1"]);
    expect(held).toBeGreaterThan(0);
  }
  // The button is still now. What was left for later is drawn when it is due, one a frame.
  const turns: string[] = [];
  for (let i = 0; i < 4; i += 1) {
    const { drawn, held } = render(frame({ light }));
    turns.push(...drawn);
    if (!held) break;
    now += held;
  }
  expect(turns).toEqual(["2", "3"]);
  expect(render(frame({ light })).drawn).toEqual([]);
  // Half the blur is 4 px: a button that moves further shows through it at once.
  now += 8;
  expect(render(frame({ light, x: 153 })).drawn).toEqual(["1"]);
  now += 8;
  expect(render(frame({ light, x: 156 })).drawn).toEqual(["1", "2", "3"]);
  // And a change of its own never waits.
  now += 8;
  expect(render(frame({ light, x: 157, panel: 0.1 })).drawn).toContain("2");
});

test("a control on a frosted panel waits with changes that the panel's blur hides", () => {
  const { render, renderer } = setup([1, 2, 3]);
  showPage(renderer);
  const frame = (x: number) => [
    surface(1, [x, 100, 60, 40]),
    surface(2, [20, 120, 360, 200], { frost: 8 }),
    surface(3, [100, 150, 200, 100], { frost: 2 }),
  ];
  render(frame(150));
  now += 8;
  // More than half the control's own blur, but it sees the button through the panel.
  expect(render(frame(153)).drawn).toEqual(["1"]);
  now += 8;
  expect(render(frame(156)).drawn).toEqual(["1", "2", "3"]);
});

test("a frosted panel still waits after it scrolled along with the glass under it", () => {
  const { render, renderer } = setup([1, 2]);
  showPage(renderer);
  const frame = (y: number, light = 0) => [
    surface(1, [150, 300 - y, 60, 40], { light }),
    surface(2, [20, 320 - y, 360, 100], { frost: 8 }),
  ];
  const draw = (y: number, light = 0) => render(frame(y, light), y).drawn;
  expect(draw(0)).toEqual(["1", "2"]);
  now += 8;
  // Everything moved together, so nothing looks different and nothing is drawn.
  expect(draw(50)).toEqual([]);
  now += 8;
  // The panel was drawn where it no longer is, but the button is where it was for the panel.
  expect(draw(50, 0.1)).toEqual(["1"]);
});

test("a shadow has a small canvas of its own, drawn only when the shadow changes", () => {
  const { render, renderer } = setup([1]);
  renderer.attach(1, null, true);
  const wide = [80, 80, 80, 80] as const;
  const bar = (light: number, width = 240, shade = 0): SurfaceFrame => ({
    ...surface(1, [60, 600, width, 60], { light }),
    cast: wide,
    material: {
      ...material(0),
      shadow: { x: 0, y: 8, blur: 48, spread: 0, color: [0, 0, 0, 0.36 + shade] },
    },
  });
  // (240 + 160) x (60 + 160) CSS px in pixels of a quarter of the shadow's sigma of 24: 6 px.
  const first = render([bar(0)]);
  expect(first.shown.sort()).toEqual(["1 840x300", "1 shadow 67x37"]);
  // Both in one picture: each costs the worker a wait for the GPU.
  expect(first.taken).toBe(1);
  now += 1000 / 60;
  expect(render([bar(0)]).shown).toEqual([]);
  now += 1000 / 60;
  expect(render([bar(0.1)]).shown).toContain("1 840x300");
  now += 1000 / 60;
  expect(render([bar(0.1, 250)]).shown).toContain("1 shadow 69x37");
  // And a shadow that only gets darker is not drawn again all around the glass.
  now += 1000 / 60;
  const { parts } = render([bar(0.1, 250, 0.1)]);
  const glass = parts.filter((part) => !part.cast);
  expect(parts.some((part) => part.cast)).toBe(true);
  for (const part of glass) expect(part.width * part.height).toBeLessThan(870 * 300);
});
