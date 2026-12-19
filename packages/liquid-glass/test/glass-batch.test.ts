import { expect, test } from "vite-plus/test";
import type { Material, Shape, SurfaceFrame } from "../src/protocol";
import { arrangeShapes, GlassPass, readBounds, type GlassDraw } from "../src/render/glass";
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

function draw(shapes: Shape[], backdrop: object, surfaceMaterial = material): GlassDraw {
  const surface: SurfaceFrame = {
    id: 1,
    rank: 1,
    screen: { x: 0, y: 0, width: 100, height: 40 },
    size: { width: 100, height: 40 },
    shapes,
    material: surfaceMaterial,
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

test("a lifted selection reserves the backdrop sampled beyond its refracted edge", () => {
  const lens: Shape = {
    ...shape(0),
    role: "lens",
    lift: 1,
    rect: { x: 0, y: 0, width: 116, height: 72 },
  };
  const [left, top, right, bottom] = readBounds(draw([lens], {}).set);
  const reach = 72 * (0.055 + 0.046);
  expect(left).toBeLessThan(-reach);
  expect(top).toBeLessThan(-reach);
  expect(right).toBeGreaterThan(116 + reach);
  expect(bottom).toBeGreaterThan(72 + reach);
  expect(readBounds(draw([{ ...lens, role: "slider" }], {}).set)).toEqual([-4, -4, 120, 76]);
});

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

test("a batch sets a material once for surfaces whose materials are equal copies", () => {
  const recording = recordingGl();
  const glass = new GlassPass(recording.gl);
  recording.calls.length = 0;
  const page = {};
  // The material's optics are dark, bezel, pull and falloff.
  const bezels = () =>
    recording
      .named("uniform4f")
      .filter((call) => recording.uniformName(call.args[0]) === "uOptics")
      .map((call) => call.args[2]);
  glass.beginBatch();
  glass.draw(draw([shape(0)], page, structuredClone(material)));
  glass.draw(draw([shape(50)], page, structuredClone(material)));
  glass.draw(draw([shape(0)], page, { ...material, bezel: 20 }));
  glass.draw(draw([shape(50)], page, { ...material, dim: 0.5, bezel: 20 }));
  glass.endBatch();
  expect(bezels()).toEqual([12, 20, 20]);
  expect(recording.named("drawArrays")).toHaveLength(4);
  // A new batch knows nothing of what the last one set.
  glass.beginBatch();
  glass.draw(draw([shape(0)], page, structuredClone(material)));
  glass.endBatch();
  expect(bezels()).toEqual([12, 20, 20, 12]);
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

test("extended glass starts linking upfront without blocking startup LINK_STATUS, and cleans up on dispose", () => {
  const recording = recordingGl();
  const pending = GlassPass.begin(recording.gl);
  // Both shaders were kicked off via linkProgram before any LINK_STATUS query.
  expect(recording.named("linkProgram")).toHaveLength(2);
  expect(recording.named("getProgramParameter")).toHaveLength(0);

  const glass = new GlassPass(recording.gl, pending);
  // Startup only validates the body program; the extended variant waits until first use.
  expect(recording.named("getProgramParameter")).toHaveLength(1);
  glass.dispose();
  // Disposing before any extended draw still releases the pending program and its shaders.
  expect(recording.named("deleteProgram")).toHaveLength(2);
  expect(recording.named("deleteShader")).toHaveLength(4);
});

test("selection ink and label coordinates follow the bar without leaking into other draws", () => {
  const recording = recordingGl();
  const glass = new GlassPass(recording.gl);
  const labels = { texture: {}, map: [0.01, 0.025, 0, 0] as const };
  const page = {};
  const bar: Shape = {
    ...shape(0),
    rect: { x: -5, y: -2, width: 110, height: 44 },
    selectionColor: [0, 0.6, 1, 1],
  };
  const pill: Shape = { ...shape(0), role: "pill" };
  glass.beginBatch();
  glass.draw({ ...draw([bar, pill], page), labels });
  glass.draw({ ...draw([shape(0), pill], page), labels });
  glass.endBatch();
  const values = (call: string, uniform: string) =>
    recording
      .named(call)
      .filter((entry) => recording.uniformName(entry.args[0]) === uniform)
      .map((entry) => entry.args.slice(1));
  expect(values("uniform1i", "uLabeled")).toEqual([[2], [1]]);
  expect(values("uniform4f", "uSelectionColor")).toEqual([[0, 0.6, 1, 1]]);
  const [scaled, rest] = values("uniform4f", "uLabelMap");
  expect(scaled?.[0]).toBeCloseTo(1 / 110, 6);
  expect(scaled?.[1]).toBeCloseTo(1 / 44, 6);
  expect(scaled?.[2]).toBeCloseTo(5 / 110, 6);
  expect(scaled?.[3]).toBeCloseTo(2 / 44, 6);
  expect(rest).toEqual(labels.map);
});
