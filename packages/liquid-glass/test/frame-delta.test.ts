import { expect, test } from "vite-plus/test";
import type { FrameUpdate, Material, Shape, SurfaceUpdate } from "../src/protocol";
import { Renderer } from "../src/render/renderer";
import { recordingGl } from "./gl-stub";

const material: Material = {
  kind: "regular",
  appearance: "light",
  frost: 0,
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
  shadow: { x: 0, y: 4, blur: 12, spread: 0, color: [0, 0, 0, 0.2] },
};

const shapes: Shape[] = [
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

function setup() {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const canvas = {
    width: 256,
    height: 256,
    transferToImageBitmap: () => ({ close() {} }),
  } as unknown as OffscreenCanvas;
  const renderer = new Renderer(canvas, recordingGl().gl, false);
  const placeholder = () => {
    const context = { globalCompositeOperation: "", clearRect() {}, drawImage() {} };
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return { width: 0, height: 0, getContext: () => context } as unknown as OffscreenCanvas;
  };
  renderer.attach(1, placeholder());
  let sequence = 0;
  /** A frame of surface 1 at `x`, with `parts` (material, shapes) only where given. */
  const update = (x: number, parts: Partial<SurfaceUpdate> = {}): FrameUpdate => {
    sequence += 1;
    return {
      type: "frame",
      sequence,
      time: sequence * 16,
      viewport: { width: 800, height: 600, dpr: 1 },
      scroll: new Float32Array(0),
      surfaces: [
        {
          id: 1,
          rank: 1,
          screen: { x, y: 10, width: 100, height: 40 },
          size: { width: 100, height: 40 },
          opacity: 1,
          bleed: [20, 20, 20, 20],
          labelsInGlass: false,
          ...parts,
        },
      ],
      offscreen: [],
    };
  };
  return { renderer, placeholder, update };
}

test("a frame without material and shapes draws with the ones last sent", () => {
  const { renderer, update } = setup();
  const first = renderer.complete(update(10, { material, shapes }));
  expect(renderer.render(first).surfaces).toBe(1);
  const next = renderer.complete(update(10));
  expect(next.surfaces[0]?.material).toBe(material);
  expect(next.surfaces[0]?.shapes).toBe(shapes);
  // It is the same frame as before, so there is nothing to draw.
  expect(renderer.render(next).surfaces).toBe(0);
  // Moved, it is drawn again.
  expect(renderer.render(renderer.complete(update(30))).surfaces).toBe(1);
});

test("a change carried by a frame that is replaced before it is drawn still counts", () => {
  const { renderer, update } = setup();
  renderer.complete(update(10, { material, shapes }));
  const dark: Material = { ...material, appearance: "dark" };
  // Never drawn: the worker drops a frame when a newer one arrives first.
  renderer.complete(update(10, { material: dark }));
  const drawn = renderer.complete(update(10));
  expect(drawn.surfaces[0]?.material).toBe(dark);
  expect(drawn.surfaces[0]?.shapes).toBe(shapes);
});

test("what was sent survives a lost context, and a detached surface forgets it", () => {
  const { renderer, placeholder, update } = setup();
  renderer.complete(update(10, { material, shapes }));
  renderer.lose();
  renderer.restore(recordingGl().gl);
  const restored = renderer.complete(update(10));
  expect(restored.surfaces[0]?.material).toBe(material);
  expect(renderer.render(restored).surfaces).toBe(1);
  renderer.detach(1);
  renderer.attach(1, placeholder());
  // Attached again, it has to be sent whole before it can be drawn.
  expect(renderer.complete(update(10)).surfaces).toHaveLength(0);
  expect(renderer.complete(update(10, { material, shapes })).surfaces).toHaveLength(1);
});

test("scrolling back where it was is a change, however the offsets are kept", () => {
  const { renderer, update } = setup();
  const scrolled = (y: number) => ({ ...update(10), scroll: Float32Array.of(0, 0, y) });
  renderer.complete(update(10, { material, shapes }));
  const drawn = (y: number) => renderer.render(renderer.complete(scrolled(y))).surfaces;
  expect(drawn(10)).toBe(1);
  expect(drawn(10)).toBe(0);
  expect(drawn(20)).toBe(1);
  expect(drawn(20)).toBe(0);
  expect(drawn(10)).toBe(1);
});
