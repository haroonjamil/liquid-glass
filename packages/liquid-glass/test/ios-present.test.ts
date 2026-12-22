import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import type { Material, Shape, SurfaceFrame } from "../src/protocol";
import { Renderer } from "../src/render/renderer";
import { recordingGl } from "./gl-stub";

/** How large placeholders are presented on iOS, and when glass under them redraws them. */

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
  const presented: string[] = [];
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const canvas = {
    width: 256,
    height: 256,
    transferToImageBitmap: () => ({ size: `${canvas.width}x${canvas.height}`, close() {} }),
  } as unknown as OffscreenCanvas;
  const renderer = new Renderer(canvas, recordingGl().gl, ios);
  for (const id of ids) {
    const contexts: Record<string, unknown> = {
      "2d": {
        globalCompositeOperation: "",
        clearRect() {},
        drawImage: () => presented.push(`${id} copied`),
      },
      bitmaprenderer: {
        transferFromImageBitmap: (bitmap: { size: string }) =>
          presented.push(`${id} handed over at ${bitmap.size}`),
      },
    };
    let kind = "";
    const placeholder = {
      width: 1,
      height: 1,
      // A canvas has one kind of context for life.
      getContext(asked: string) {
        kind ||= asked;
        return kind === asked ? contexts[asked] : null;
      },
    };
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    renderer.attach(id, placeholder as unknown as OffscreenCanvas);
  }
  let sequence = 0;
  /** Draws a frame and says what it presented. */
  const render = (surfaces: SurfaceFrame[], hold = false, scrolled = 0) => {
    sequence += 1;
    presented.length = 0;
    const timings = renderer.render(
      {
        type: "frame",
        sequence,
        time: now,
        viewport: { width: 400, height: 800, dpr: 3 },
        scroll: Float32Array.of(0, 0, scrolled),
        surfaces,
        offscreen: [],
      },
      hold,
    );
    return { presented: [...presented], held: timings.held };
  };
  return { render, renderer, presented };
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

test("on iOS a large placeholder is handed the canvas's pixels, small ones share a copy", () => {
  const { render } = setup([1, 2, 3]);
  const frame = [
    surface(1, [20, 20, 40, 30]),
    surface(2, [90, 20, 40, 30]),
    surface(3, [40, 300, 300, 200]),
  ];
  expect(render(frame).presented).toEqual([
    "1 copied",
    "2 copied",
    // (300 + 40) x (200 + 40) CSS px at 3x: exactly its own size, so nothing is scaled.
    "3 handed over at 1020x720",
  ]);
});

test("a held frame is drawn at once and shown all together when it is due", () => {
  const { render, renderer, presented } = setup([1, 2]);
  const frame = [surface(1, [20, 20, 40, 30]), surface(2, [40, 300, 300, 200])];
  expect(render(frame, true).presented).toEqual([]);
  renderer.present();
  expect(presented).toEqual(["1 copied", "2 handed over at 1020x720"]);
  // Nothing is left to show, and what one frame drew is not shown with the next.
  presented.length = 0;
  renderer.present();
  expect(presented).toEqual([]);
});

test("elsewhere every placeholder is copied", () => {
  const { render } = setup([1], false);
  expect(render([surface(1, [40, 300, 300, 200])]).presented).toEqual(["1 copied"]);
});

test("surfaces that move together share one canvas size, and get their own once still", () => {
  const { render } = setup([1, 2]);
  const panel = surface(1, [20, 400, 340, 300]);
  const button = (light: number) => surface(2, [20, 20, 200, 100], { light });
  // A canvas resized from one to the other would cost WebKit most of a frame, every frame.
  expect(render([panel, button(0)]).presented).toEqual([
    "1 handed over at 1140x1020",
    "2 handed over at 1140x1020",
  ]);
  now += 1000 / 120;
  const moving = render([panel, button(0.1)]);
  expect(moving.presented).toEqual(["2 handed over at 1140x1020"]);
  // The worker draws the last frame again when that is due.
  now += moving.held;
  const still = render([panel, button(0.1)]);
  expect(still).toEqual({ presented: ["2 handed over at 720x420"], held: 0 });
  now += 1000;
  expect(render([panel, button(0.1)]).presented).toEqual([]);
});

test("a frosted panel waits with changes under it that its blur hides, and no others", () => {
  const { render, renderer } = setup([1, 2, 3]);
  showPage(renderer);
  const frame = ({ light = 0, x = 150, panel = 0 }) => [
    surface(1, [x, 100, 60, 40], { light }),
    surface(2, [20, 120, 360, 200], { frost: 8, light: panel }),
    surface(3, [100, 150, 200, 100], { frost: 8 }),
  ];
  const drawn = (presented: string[]) => presented.map((p) => p[0]).sort();
  expect(render(frame({})).presented.length).toBe(3);
  let light = 0;
  for (let i = 0; i < 24; i += 1) {
    now += 1000 / 120;
    light += 0.01;
    const { presented, held } = render(frame({ light }));
    // Only the button under them, on every frame.
    expect(presented).toEqual(["1 copied"]);
    expect(held).toBeGreaterThan(0);
  }
  // The button is still now. What was left for later is drawn when it is due, one a frame.
  const turns: string[] = [];
  for (let i = 0; i < 4; i += 1) {
    const { presented, held } = render(frame({ light }));
    turns.push(...presented.map((p) => p[0]));
    if (!held) break;
    now += held;
  }
  // The smaller panel was drawn as large as the other: at rest it gets a canvas of its own size.
  expect(turns).toEqual(["2", "3", "3"]);
  expect(render(frame({ light })).presented).toEqual([]);
  // Half the blur is 4 px: a button that moves further shows through it at once.
  now += 8;
  expect(drawn(render(frame({ light, x: 153 })).presented)).toEqual(["1"]);
  now += 8;
  expect(drawn(render(frame({ light, x: 156 })).presented)).toEqual(["1", "2", "3"]);
  // And a change of its own never waits.
  now += 8;
  expect(drawn(render(frame({ light, x: 157, panel: 0.1 })).presented)).toContain("2");
});

test("a control on a frosted panel waits with changes that the panel's blur hides", () => {
  const { render, renderer } = setup([1, 2, 3]);
  showPage(renderer);
  const frame = (x: number) => [
    surface(1, [x, 100, 60, 40]),
    surface(2, [20, 120, 360, 200], { frost: 8 }),
    surface(3, [100, 150, 200, 100], { frost: 2 }),
  ];
  const drawn = (presented: string[]) => presented.map((p) => p[0]).sort();
  render(frame(150));
  now += 8;
  // More than half the control's own blur, but it sees the button through the panel.
  expect(drawn(render(frame(153)).presented)).toEqual(["1"]);
  now += 8;
  expect(drawn(render(frame(156)).presented)).toEqual(["1", "2", "3"]);
});

test("a frosted panel still waits after it scrolled along with the glass under it", () => {
  const { render, renderer } = setup([1, 2]);
  showPage(renderer);
  const frame = (y: number, light = 0) => [
    surface(1, [150, 300 - y, 60, 40], { light }),
    surface(2, [20, 320 - y, 360, 100], { frost: 8 }),
  ];
  const draw = (y: number, light = 0) => render(frame(y, light), false, y).presented;
  expect(draw(0).length).toBe(2);
  now += 8;
  // Everything moved together, so nothing looks different and nothing is drawn.
  expect(draw(50)).toEqual([]);
  now += 8;
  // The panel was drawn where it no longer is, but the button is where it was for the panel.
  expect(draw(50, 0.1)).toEqual(["1 copied"]);
});
