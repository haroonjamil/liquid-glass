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

/** Glass over the page; the higher its id the higher it is stacked. */
const glass = (id: number, opacity: number, x = 100 * id): SurfaceFrame => ({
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
  material,
  opacity,
  bleed: [10, 10, 10, 10],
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

function setup(ids: readonly number[]) {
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
    upsert: Array.from({ length: 30 }, (_, index) => stripe(index + 1)),
    remove: [],
    bitmaps: [],
    releaseBitmaps: [],
    backdrop: [1, 1, 1, 1],
  });
  let sequence = 0;
  /** Renders with the page scrolled by `y`: who is drawn again, and when it wants another go. */
  const frame = (y: number, surfaces: SurfaceFrame[]) => {
    sequence += 1;
    const timings = renderer.render({
      type: "frame",
      sequence,
      time: now,
      viewport: VIEW,
      scroll: Float32Array.of(0, 0, y),
      surfaces,
      offscreen: [],
      trace: true,
    });
    return { drawn: timings.redrawn ?? [], held: timings.held };
  };
  return { frame, recording };
}

test("glass nobody sees takes turns while the page scrolls under it", () => {
  const { frame } = setup([1, 2, 3]);
  const surfaces = [glass(1, 1), glass(2, 0), glass(3, 0)];
  // All are drawn once: any may show at any moment.
  expect(frame(0, surfaces).drawn).toEqual([1, 2, 3]);
  const seen: number[] = [];
  for (let step = 1; step <= 60; step += 1) {
    now += 16;
    const { drawn } = frame(step * 5, surfaces);
    expect(drawn).toContain(1);
    expect(drawn.length).toBeLessThanOrEqual(2);
    seen.push(...drawn.filter((id) => id !== 1));
  }
  // 960 ms: each about every 400 ms.
  expect(seen.filter((id) => id === 2)).toHaveLength(2);
  expect(seen.filter((id) => id === 3)).toHaveLength(2);
});

test("glass that begins to show is current in that very frame", () => {
  const { frame } = setup([1, 2]);
  frame(0, [glass(1, 1), glass(2, 0)]);
  now += 16;
  expect(frame(5, [glass(1, 1), glass(2, 0)]).drawn).toEqual([1]);
  now += 16;
  expect(frame(5, [glass(1, 1), glass(2, 0.01)]).drawn).toEqual([2]);
});

test("once nothing moves, glass nobody sees is still brought up to date", () => {
  const { frame } = setup([1, 2]);
  const surfaces = [glass(1, 1), glass(2, 0)];
  frame(0, surfaces);
  now += 16;
  const { held } = frame(5, surfaces);
  expect(held).toBeGreaterThan(0);
  now += held!;
  expect(frame(5, surfaces).drawn).toEqual([2]);
  now += 500;
  expect(frame(5, surfaces).drawn).toEqual([]);
});

test("glass does not look through glass nobody sees", () => {
  const over = (opacity: number) => {
    const { frame, recording } = setup([1, 2]);
    frame(0, [glass(1, opacity, 100), glass(2, 1, 120)]);
    now += 16;
    recording.calls.length = 0;
    const { drawn } = frame(5, [glass(1, opacity, 100), glass(2, 1, 120)]);
    return { drawn, copies: recording.named("blitFramebuffer").length };
  };
  // Stacked glass reads a copy of the page with the lower glass drawn into it.
  expect(over(1).copies).toBeGreaterThan(0);
  expect(over(0)).toEqual({ drawn: [2], copies: 0 });
});
