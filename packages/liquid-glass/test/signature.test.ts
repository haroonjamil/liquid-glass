import { expect, test } from "vite-plus/test";
import type { Material, Shape, SurfaceFrame } from "../src/protocol";
import { Hash, hashSurface } from "../src/render/renderer";

function key(surface: SurfaceFrame): string {
  const hash = new Hash();
  hash.begin();
  hashSurface(hash, surface);
  hash.finish();
  return `${hash.lo}:${hash.hi}`;
}

// Every field set, optional ones included: a field added to the protocol must be added here.
const shape: Required<Shape> = {
  role: "lens",
  rect: { x: 10, y: 12, width: 40, height: 30 },
  radii: [15, 15, 15, 15],
  smoothing: 1,
  lift: 0.5,
  expansion: 0.67,
  magnify: 1.2,
  alpha: 1,
  merge: 12,
  taperMerge: true,
  tint: [1, 0.5, 0.25, 0.1],
  stretchLabels: true,
  selectionLens: "tab",
  selectionColor: [0, 0.57, 1, 1],
  light: 0.2,
};
const material: Required<Material> = {
  kind: "regular",
  appearance: "light",
  frost: 6,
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
  tint: [1, 1, 1, 0.1],
  dim: 0.1,
  shadow: { x: 0, y: 4, blur: 20, spread: 1, color: [0, 0, 0, 0.2] },
  lightAngle: 0.5,
};
const surface: Required<SurfaceFrame> = {
  id: 3,
  rank: 2,
  screen: { x: 100, y: 50, width: 200, height: 120 },
  size: { width: 200, height: 120 },
  shapes: [{ ...shape, role: "body" }, shape],
  material,
  opacity: 1,
  bleed: [20, 20, 20, 20],
  cast: [40, 40, 40, 40],
  was: [30, 30, 30, 30],
  labelsInGlass: true,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** The path to every leaf value (number, string or boolean) in `value`. */
function leaves(value: unknown, path: string[] = []): string[][] {
  if (!isRecord(value)) return [path];
  return Object.entries(value).flatMap(([name, child]) => leaves(child, [...path, name]));
}

/** `surface` with the leaf at `path` changed. */
function changed(path: string[]): SurfaceFrame {
  const copy = structuredClone(surface);
  let node: unknown = copy;
  for (const name of path.slice(0, -1)) node = isRecord(node) ? node[name] : undefined;
  const name = path.at(-1);
  if (!isRecord(node) || name === undefined) throw new Error(`no leaf at ${path.join(".")}`);
  const value = node[name];
  node[name] =
    typeof value === "number" ? value + 0.5 : typeof value === "string" ? `${value}x` : !value;
  return copy;
}

test("a change to any field of a surface changes its hash", () => {
  const base = key(surface);
  const paths = leaves(surface);
  for (const path of paths) expect(key(changed(path)), path.join(".")).not.toBe(base);
  const names = paths.map((path) => path.join("."));
  expect(names).toContain("material.shadow.color.3");
  expect(names).toContain("shapes.1.smoothing");
  expect(names).toContain("material.lightAngle");
});

test("null, missing and present values hash apart", () => {
  const variants: SurfaceFrame[] = [
    surface,
    { ...surface, material: { ...material, shadow: null } },
    { ...surface, material: { ...material, tint: null } },
    { ...surface, material: { ...material, lightAngle: null } },
    { ...surface, material: { ...material, lightAngle: undefined } },
    { ...surface, shapes: [{ ...shape, tint: null }] },
    { ...surface, shapes: [{ ...shape, smoothing: undefined }] },
    { ...surface, shapes: [shape] },
    { ...surface, shapes: [] },
    { ...surface, cast: undefined },
    { ...surface, was: undefined },
  ];
  expect(new Set(variants.map(key)).size).toBe(variants.length);
});

test("values JSON.stringify writes alike hash the same, in any key order", () => {
  const base = key(surface);
  expect(key({ ...surface, rank: -0 })).toBe(key({ ...surface, rank: 0 }));
  expect(key({ ...surface, opacity: Number.NaN })).toBe(key({ ...surface, opacity: Infinity }));
  expect(key({ ...surface, material: { ...material, lightAngle: Number.NaN } })).toBe(
    key({ ...surface, material: { ...material, lightAngle: null } }),
  );
  const reordered: SurfaceFrame = {
    labelsInGlass: surface.labelsInGlass,
    bleed: surface.bleed,
    cast: surface.cast,
    was: surface.was,
    opacity: surface.opacity,
    material: surface.material,
    shapes: surface.shapes,
    size: surface.size,
    screen: surface.screen,
    rank: surface.rank,
    id: surface.id,
  };
  expect(JSON.stringify(reordered)).not.toBe(JSON.stringify(surface));
  expect(key(reordered)).toBe(base);
});
