import { expect, test } from "vite-plus/test";
import type { Material, Shape, SurfaceFrame } from "../src/protocol";
import { arrangeShapes, GlassPass, type GlassDraw } from "../src/render/glass";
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
  shadow: null,
};

function shape(x: number, tint: Shape["tint"] = null): Shape {
  return {
    role: "body",
    rect: { x, y: 0, width: 40, height: 40 },
    radii: [12, 12, 12, 12],
    lift: 0,
    magnify: 1,
    alpha: 1,
    merge: 0,
    tint,
    light: 0,
  };
}

function draw(shapes: Shape[], backdrop: object): GlassDraw {
  const surface: SurfaceFrame = {
    id: 1,
    rank: 1,
    screen: { x: 0, y: 0, width: 100, height: 40 },
    size: { width: 100, height: 40 },
    shapes,
    material,
    opacity: 1,
    bleed: [0, 0, 0, 0],
    labelsInGlass: false,
  };
  return {
    surface,
    set: arrangeShapes(surface),
    framebuffer: null,
    targetWidth: 256,
    targetHeight: 256,
    scissor: [0, 0, 100, 40],
    fragToLocal: [1, -1, 0, 256],
    pixel: 1,
    backdrop,
    viewport: { width: 800, height: 600 },
    frost: null,
    labels: null,
    blend: false,
    opacity: 1,
  };
}

test("a batch of glass sets shared state once and uploads only the shapes drawn", () => {
  const recording = recordingGl();
  const glass = new GlassPass(recording.gl);
  const samplers = () =>
    recording
      .named("uniform1i")
      .map((call) => recording.uniformName(call.args[0]))
      .filter((name) => name === "uBackdrop" || name === "uFrost" || name === "uLabels");
  // The samplers' units are set when the program is made.
  expect(samplers()).toEqual(["uBackdrop", "uFrost", "uLabels"]);
  recording.calls.length = 0;
  const page = {};
  glass.beginBatch();
  glass.draw(draw([shape(0, [1, 0, 0, 0.5])], page));
  glass.draw(draw([shape(0), shape(50)], page));
  glass.draw(draw([shape(10)], page));
  glass.endBatch();
  expect(samplers()).toEqual([]);
  expect(recording.named("useProgram")).toHaveLength(1);
  expect(recording.named("bindFramebuffer")).toHaveLength(1);
  expect(recording.named("viewport")).toHaveLength(1);
  expect(recording.named("enable")).toHaveLength(1);
  expect(recording.named("drawArrays")).toHaveLength(3);
  // Backdrop, an empty frost and empty labels, bound once each.
  expect(recording.named("bindTexture")).toHaveLength(3);
  const tints = recording
    .named("uniform4fv")
    .filter((call) => recording.uniformName(call.args[0]) === "uShapeTint");
  expect(tints.map((call) => call.args[3])).toEqual([4, 8, 4]);
  // A shape without a tint after one with: its slot is cleared, not left as it was.
  const last = tints.at(-1)?.args[1] as Float32Array;
  expect(Array.from(last.subarray(0, 4))).toEqual([0, 0, 0, 0]);
  // The batch leaves blending off, as a single draw does.
  expect(recording.named("disable").at(-1)?.args).toEqual([recording.gl.BLEND]);
});

test("draws outside a batch set everything each time", () => {
  const recording = recordingGl();
  const glass = new GlassPass(recording.gl);
  recording.calls.length = 0;
  const page = {};
  glass.draw(draw([shape(0)], page));
  glass.draw(draw([shape(0)], page));
  expect(recording.named("useProgram")).toHaveLength(2);
  expect(recording.named("bindFramebuffer")).toHaveLength(2);
  expect(recording.named("bindTexture")).toHaveLength(6);
});
