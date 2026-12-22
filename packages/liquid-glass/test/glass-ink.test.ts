import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import type { Item, Material, SurfaceFrame } from "../src/protocol";
import { Renderer } from "../src/render/renderer";
import { recordingGl } from "./gl-stub";

const VIEW = { width: 800, height: 600, dpr: 2 };

const material: Material = {
  kind: "regular",
  appearance: "light",
  frost: 8,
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
};

/** Glass with 100 px of canvas around it; the higher its id the higher it is stacked. */
const glass = (id: number, x: number, look: Partial<Material> = {}): SurfaceFrame => ({
  id,
  rank: id,
  screen: { x, y: 300, width: 80, height: 40 },
  size: { width: 80, height: 40 },
  shapes: [
    {
      role: "body",
      rect: { x: 0, y: 0, width: 80, height: 40 },
      radii: [12, 12, 12, 12],
      lift: 0,
      magnify: 1,
      alpha: 1,
      merge: 0,
      tint: null,
      light: 0,
    },
  ],
  material: { ...material, ...look },
  opacity: 1,
  bleed: [100, 100, 100, 100],
  labelsInGlass: false,
});

const stripe = (key: number): Item => ({
  kind: "box",
  key,
  owner: 0,
  order: key,
  scroller: 0,
  clip: 0,
  opacity: 1,
  rect: { x: 0, y: key * 60, width: VIEW.width, height: 30 },
  radii: [0, 0, 0, 0],
  fill: [0.2, 0.4, 0.6, 1],
  border: [0, 0, 0, 0],
  borderColor: [0, 0, 0, 0],
  shadows: [],
});

let now = 0;
beforeEach(() => {
  now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
});
afterEach(() => void vi.restoreAllMocks());

function setup(ids: readonly number[], items: readonly Item[] = []) {
  const canvas = () => {
    const context = { globalCompositeOperation: "source-over", clearRect() {}, drawImage() {} };
    const made = {
      width: 256,
      height: 256,
      getContext: () => context,
      transferToImageBitmap: () => ({ close() {} }),
    };
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return made as unknown as OffscreenCanvas;
  };
  const recording = recordingGl();
  const renderer = new Renderer(canvas(), recording.gl, false);
  for (const id of ids) renderer.attach(id, canvas());
  renderer.display({
    reset: true,
    scrollers: [],
    clips: [],
    upsert: [...Array.from({ length: 10 }, (_, index) => stripe(index + 1)), ...items],
    remove: [],
    bitmaps: [],
    releaseBitmaps: [],
    backdrop: [1, 1, 1, 1],
  });
  let sequence = 0;
  /** Which surfaces a frame draws again. */
  const frame = (...surfaces: SurfaceFrame[]) => {
    now += 16;
    sequence += 1;
    const timings = renderer.render({
      type: "frame",
      sequence,
      time: now,
      viewport: VIEW,
      scroll: Float32Array.of(0, 0, 0),
      surfaces,
      offscreen: [],
      trace: true,
    });
    return timings.redrawn ?? [];
  };
  return { frame };
}

/** A lower surface and one 120 px to its right, which reads some 30 px around itself. */
const LEFT = 100;
const RIGHT = 300;
const brighter = { shine: 0.9 };

test("room in the canvas for what may come does not count as glass under other glass", () => {
  const { frame } = setup([1, 2]);
  expect(frame(glass(1, LEFT), glass(2, RIGHT))).toEqual([1, 2]);
  // The canvas of 1 reaches into what 2 reads, but there is nothing in it there.
  expect(frame(glass(1, LEFT, brighter), glass(2, RIGHT))).toEqual([1]);
});

test("a shadow deep enough to show under other glass counts, a faint one no further than it shows", () => {
  const cast = (alpha: number) =>
    ({
      shadow: { x: 0, y: 8, blur: 96, spread: 0, color: [0, 0, 0, alpha] },
    }) satisfies Partial<Material>;
  for (const [alpha, drawn] of [
    [0.36, [1, 2]],
    [0.001, [1]],
  ] as const) {
    const { frame } = setup([1, 2]);
    frame(glass(1, LEFT, cast(alpha)), glass(2, RIGHT));
    expect(frame(glass(1, LEFT, { ...cast(alpha), ...brighter }), glass(2, RIGHT))).toEqual(drawn);
  }
});

test("a badge that hangs over the edge of glass shows in the glass above", () => {
  const badge = (x: number): Item => ({
    ...stripe(50),
    owner: 1,
    rect: { x, y: 310, width: 90, height: 10 },
  });
  for (const [x, drawn] of [
    [LEFT + 70, [1, 2]],
    [LEFT - 70, [1]],
  ] as const) {
    const { frame } = setup([1, 2], [badge(x)]);
    frame({ ...glass(1, LEFT), labelsInGlass: true }, glass(2, RIGHT));
    const next = { ...glass(1, LEFT, brighter), labelsInGlass: true };
    expect(frame(next, glass(2, RIGHT))).toEqual(drawn);
  }
});

test("glass that grows out into its room is seen from that frame on", () => {
  const { frame } = setup([1, 2]);
  const small = glass(1, LEFT);
  frame(small, glass(2, RIGHT));
  const [body] = small.shapes;
  const grown = { ...small, shapes: [{ ...body, rect: { x: 0, y: 0, width: 175, height: 40 } }] };
  expect(frame(grown, glass(2, RIGHT))).toEqual([1, 2]);
  expect(frame(small, glass(2, RIGHT))).toEqual([1, 2]);
  expect(frame(small, glass(2, RIGHT))).toEqual([]);
});
