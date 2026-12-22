import { expect, test } from "vite-plus/test";
import type { DisplayListPatch, Item, Material, Shape, SurfaceFrame } from "../src/protocol";
import { Renderer } from "../src/render/renderer";
import { recordingGl } from "./gl-stub";

const VIEW = { width: 800, height: 600, dpr: 3 };
/** The page's own scroller, and the one of everything fixed to the viewport. */
const PAGE = 0;
const FIXED = 1;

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

const shapes: readonly Shape[] = [
  {
    role: "body",
    rect: { x: 0, y: 0, width: 100, height: 40 },
    radii: [12, 12, 12, 12],
    lift: 0,
    magnify: 1,
    alpha: 1,
    merge: 0,
    tint: null,
    light: 0,
  },
];

function glass(id: number, y: number, more: Partial<SurfaceFrame> = {}): SurfaceFrame {
  return {
    id,
    rank: id,
    screen: { x: 300, y, width: 100, height: 40 },
    size: { width: 100, height: 40 },
    shapes,
    material,
    opacity: 1,
    bleed: [20, 20, 20, 20],
    labelsInGlass: false,
    ...more,
  };
}

function box(key: number, y: number, height: number, more: Partial<Item & { kind: "box" }> = {}) {
  const item: Item = {
    kind: "box",
    key,
    owner: 0,
    order: key,
    scroller: PAGE,
    clip: 0,
    opacity: 1,
    rect: { x: 0, y, width: VIEW.width, height },
    radii: [0, 0, 0, 0],
    fill: [key / 10, 0, 0, 1],
    border: [0, 0, 0, 0],
    borderColor: [0, 0, 0, 0],
    shadows: [],
    ...more,
  };
  return item;
}

function setup(ids: readonly number[], patch: Partial<DisplayListPatch>) {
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
  const display = (change: Partial<DisplayListPatch>) =>
    renderer.display({
      reset: false,
      scrollers: [{ id: FIXED, parent: PAGE }],
      clips: [],
      upsert: [],
      remove: [],
      bitmaps: [],
      releaseBitmaps: [],
      backdrop: [1, 1, 1, 1],
      ...change,
    });
  display(patch);
  let sequence = 0;
  /** Renders with the page scrolled by `y`; returns the ids of the surfaces drawn again. */
  const drawn = (y: number, surfaces: SurfaceFrame[], more: readonly number[] = []) => {
    sequence += 1;
    const timings = renderer.render({
      type: "frame",
      sequence,
      time: sequence * 16,
      viewport: VIEW,
      scroll: Float32Array.of(PAGE, 0, y, FIXED, 0, -y, ...more),
      surfaces,
      offscreen: [],
      trace: true,
    });
    return timings.redrawn ?? [];
  };
  return { drawn, display, recording };
}

const picture = [box(1, 100, 60), box(2, 160, 200), box(3, 360, 400)];

test("glass that scrolls along with what it shows is not drawn again", () => {
  const { drawn, recording } = setup([1], { upsert: picture });
  expect(drawn(0, [glass(1, 300)])).toEqual([1]);
  recording.calls.length = 0;
  for (const y of [1, 7, 40, 100 / 3]) expect(drawn(y, [glass(1, 300 - y)])).toEqual([]);
  expect(recording.named("drawArrays")).toHaveLength(0);
});

test("glass the page scrolls under is drawn every time", () => {
  const { drawn } = setup([1], { upsert: picture });
  drawn(0, [glass(1, 300)]);
  expect(drawn(5, [glass(1, 300)])).toEqual([1]);
  expect(drawn(6, [glass(1, 300)])).toEqual([1]);
  expect(drawn(6, [glass(1, 300)])).toEqual([]);
});

test("glass is drawn again when it lands between other device px", () => {
  const { drawn } = setup([1], { upsert: picture });
  drawn(0, [glass(1, 300)]);
  expect(drawn(0.5, [glass(1, 299.5)])).toEqual([1]);
});

test("glass is drawn as it reads across the edge of the viewport", () => {
  const { drawn } = setup([1], { upsert: picture });
  drawn(0, [glass(1, 300)]);
  expect(drawn(290, [glass(1, 10)])).toEqual([1]);
  expect(drawn(291, [glass(1, 9)])).toEqual([1]);
  expect(drawn(0, [glass(1, 300)])).toEqual([1]);
});

test("a fixed background that is one flat color does not make scrolling glass change", () => {
  const root = box(9, 0, VIEW.height, { order: 0, scroller: FIXED });
  const { drawn } = setup([1], { upsert: [root, ...picture] });
  drawn(0, [glass(1, 300)]);
  expect(drawn(12, [glass(1, 288)])).toEqual([]);
  // A fixed bar coming under the glass does, and so does scrolling against it.
  const bar = box(8, 200, 20, { scroller: FIXED });
  const other = setup([1], { upsert: [root, bar, ...picture] });
  other.drawn(0, [glass(1, 400)]);
  expect(other.drawn(150, [glass(1, 250)])).toEqual([1]);
  expect(other.drawn(151, [glass(1, 249)])).toEqual([1]);
});

test("glass over one flat color is drawn again over another", () => {
  // Two sections, each far larger than what the glass reads.
  const { drawn } = setup([1], { upsert: [box(1, 0, 1000), box(2, 1000, 1000)] });
  drawn(0, [glass(1, 300)]);
  expect(drawn(200, [glass(1, 300)])).toEqual([]);
  expect(drawn(680, [glass(1, 300)])).toEqual([1]);
  expect(drawn(1200, [glass(1, 300)])).toEqual([1]);
  expect(drawn(1300, [glass(1, 300)])).toEqual([]);
});

test("a clip that stays while its content scrolls redraws the glass over it", () => {
  const INNER = 2;
  const { drawn } = setup([1], {
    scrollers: [
      { id: FIXED, parent: PAGE },
      { id: INNER, parent: PAGE },
    ],
    clips: [
      {
        id: 1,
        parent: 0,
        scroller: PAGE,
        rect: { x: 0, y: 200, width: 800, height: 300 },
        radii: [0, 0, 0, 0],
      },
    ],
    upsert: [box(1, 0, 2000, { scroller: INNER, clip: 1, border: [3, 3, 3, 3] })],
  });
  // Glass inside the scroller moves with the content, but nears the clip's edge.
  drawn(0, [glass(1, 400)], [INNER, 0, 0]);
  expect(drawn(0, [glass(1, 230)], [INNER, 0, 170])).toEqual([1]);
  // The page scrolling carries both.
  expect(drawn(20, [glass(1, 210)], [INNER, 0, 170])).toEqual([]);
});

test("labels drawn in glass that stays put are kept while the page scrolls", () => {
  const label = box(5, 310, 10, { owner: 1, scroller: FIXED });
  const { drawn, recording } = setup([1], { upsert: [...picture, label] });
  const bar = glass(1, 300, { labelsInGlass: true });
  drawn(0, [bar]);
  drawn(5, [bar]);
  recording.calls.length = 0;
  expect(drawn(10, [bar])).toEqual([1]);
  // Page items only: the label texture is not painted again.
  const spaces = recording
    .named("uniform1i")
    .filter((call) => recording.uniformName(call.args[0]) === "uSpace");
  expect(spaces).toHaveLength(0);
  expect(recording.named("drawArraysInstanced").length).toBeGreaterThan(0);
});

test("glass stacked on glass follows the glass below, not the scroll position", () => {
  const { drawn } = setup([1, 2], { upsert: picture });
  drawn(0, [glass(1, 300), glass(2, 310)]);
  expect(drawn(30, [glass(1, 270), glass(2, 280)])).toEqual([]);
  expect(drawn(30, [glass(1, 270), glass(2, 281)])).toEqual([2]);
  expect(drawn(30, [glass(1, 271), glass(2, 281)])).toEqual([1, 2]);
});

test("a viewport resized by folding toolbars redraws only the glass at its edge", () => {
  const root = (height: number) => box(9, 0, height, { order: 0, scroller: FIXED });
  const { drawn, display } = setup([1, 2], { upsert: [root(600), ...picture] });
  const at = (y: number) => [glass(1, 300 - y), glass(2, 500 - y)];
  drawn(0, at(0));
  display({ upsert: [root(630)], scrollers: [] });
  expect(drawn(10, at(10))).toEqual([2]);
  // Another color is another picture everywhere.
  display({ upsert: [{ ...root(630), fill: [0, 1, 0, 1] }], scrollers: [] });
  expect(drawn(10, at(10))).toEqual([1, 2]);
});
