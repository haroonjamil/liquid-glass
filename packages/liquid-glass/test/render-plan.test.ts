import { expect, test } from "vite-plus/test";
import type {
  DisplayListPatch,
  Item,
  Material,
  Shape,
  ShapeRole,
  SurfaceFrame,
} from "../src/protocol";
import type { Atlas } from "../src/render/atlas";
import { DisplayList } from "../src/render/display-list";
import { arrangeShapes, MAX_SHAPES } from "../src/render/glass";

// The atlas needs WebGL; these patches upload and release no bitmaps, so it is never called.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const atlas = {} as Atlas;

function patch(upsert: Item[], backdrop: [number, number, number, number] = [0, 0, 0, 0]) {
  const value: DisplayListPatch = {
    reset: false,
    scrollers: [],
    clips: [],
    upsert,
    remove: [],
    bitmaps: [],
    releaseBitmaps: [],
    backdrop,
  };
  return value;
}

function box(key: number, x: number, y: number): Item {
  return {
    kind: "box",
    key,
    owner: 0,
    order: key,
    scroller: 0,
    clip: 0,
    opacity: 1,
    rect: { x, y, width: 50, height: 50 },
    radii: [0, 0, 0, 0],
    fill: [1, 0, 0, 1],
    border: [0, 0, 0, 0],
    borderColor: [0, 0, 0, 0],
    shadows: [],
  };
}

const still = new Float32Array(4);

test("a page stamp is the newest change that reaches what glass reads", () => {
  const list = new DisplayList();
  list.apply(patch([box(1, 0, 0)]), atlas);
  const first = list.pageVersion;
  list.apply(patch([box(2, 1000, 1000)]), atlas);
  const far = list.pageVersion;
  expect(list.pageStamp([10, 10, 40, 40], still)).toBe(first);
  expect(list.pageStamp([990, 990, 1010, 1010], still)).toBe(far);
  // Within the 32 px the painter may grow an item by, but not past it.
  expect(list.pageStamp([80, 80, 90, 90], still)).toBe(first);
  expect(list.pageStamp([83, 83, 90, 90], still)).toBe(0);
  // An empty read sees only changes that touch everything.
  expect(list.pageStamp([10, 10, 10, 40], still)).toBe(0);
  list.apply(patch([], [0, 0, 0, 1]), atlas);
  const everywhere = list.pageVersion;
  expect(list.pageStamp([10, 10, 10, 40], still)).toBe(everywhere);
  expect(list.pageStamp([5000, 5000, 5010, 5010], still)).toBe(everywhere);
});

test("a page stamp follows the scroller an item moves with", () => {
  const list = new DisplayList();
  list.apply(patch([box(1, 0, 0)]), atlas);
  const version = list.pageVersion;
  const scrolled = Float32Array.of(500, 0, 0, 0);
  expect(list.pageStamp([510, 10, 540, 40], still)).toBe(0);
  expect(list.pageStamp([510, 10, 540, 40], scrolled)).toBe(version);
  expect(list.pageStamp([10, 10, 40, 40], scrolled)).toBe(0);
});

test("a page stamp follows a scroller the display list learns of after the change", () => {
  const list = new DisplayList();
  list.apply(patch([box(1, 0, 0)]), atlas);
  list.scrollOffsets(new Float32Array(0));
  // Scroller 9 is new: the scroller table is rebuilt with it the next time offsets are asked for.
  list.apply(patch([{ ...box(2, 0, 0), scroller: 9 }]), atlas);
  const version = list.pageVersion;
  const offsets = list.scrollOffsets(Float32Array.of(9, -500, 0));
  expect(Array.from(offsets)).toEqual([0, 0, 0, 0, 500, 0, 0, 0]);
  expect(list.pageStamp([510, 10, 540, 40], offsets)).toBe(version);
  expect(list.pageStamp([10, 10, 40, 40], offsets)).toBe(version - 1);
});

function shape(role: ShapeRole, x: number, alpha = 1): Shape {
  return {
    role,
    rect: { x, y: 0, width: 20, height: 20 },
    radii: [4, 4, 4, 4],
    lift: 0,
    magnify: 1,
    alpha,
    merge: 24,
    tint: null,
    light: 0,
  };
}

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

function frame(shapes: Shape[]): SurfaceFrame {
  return {
    id: 1,
    rank: 0,
    screen: { x: 0, y: 0, width: 200, height: 40 },
    size: { width: 200, height: 40 },
    shapes,
    material,
    opacity: 1,
    bleed: [0, 0, 0, 0],
    labelsInGlass: false,
  };
}

test("shapes are arranged bodies, then lenses and thumbs, then pills, visible ones only", () => {
  const pill = shape("pill", 0);
  const thumb = shape("thumb", 30);
  const body = shape("body", 60);
  const hidden = shape("body", 90, 0);
  const lens = shape("lens", 45);
  const set = arrangeShapes(frame([pill, thumb, body, hidden, lens]));
  expect(set.shapes).toEqual([body, thumb, lens, pill]);
  expect(set.bodyEnd).toBe(1);
  expect(set.lensEnd).toBe(3);
  // Shapes merge with the shapes before them in their group only.
  expect(set.merge[0]).toBe(0);
  expect(set.merge[1]).toBe(0);
  expect(set.merge[2]).toBeGreaterThan(0);
  expect(set.merge[3]).toBe(0);
});

test("morph bridges narrow continuously before release and ordinary groups keep their falloff", () => {
  const mergeAt = (gap: number, taperMerge: boolean) => {
    const left = { ...shape("body", 0), taperMerge };
    const right = { ...shape("body", 20 + gap), taperMerge };
    return arrangeShapes(frame([left, right])).merge[1];
  };
  // The smooth-min field at the midpoint crosses zero at twice the gap.
  const neck = (gap: number) => mergeAt(gap, true) - 2 * gap;
  expect(mergeAt(0, true)).toBe(24);
  expect(neck(4)).toBeGreaterThan(neck(5));
  expect(neck(5)).toBeGreaterThan(0);
  expect(mergeAt(5, false)).toBeLessThan(10);
  expect(neck(5.8)).toBeGreaterThan(0);
  expect(neck(5.8)).toBeLessThan(0.01);
  expect(neck(6)).toBeLessThan(0);
  expect(mergeAt(7.33, true)).toBeCloseTo(0);
});

test("one body alone, or hidden, arranges like any other set", () => {
  const body = shape("body", 0);
  expect(arrangeShapes(frame([body]))).toEqual({
    shapes: [body],
    bodyEnd: 1,
    lensEnd: 1,
    merge: [0],
  });
  expect(arrangeShapes(frame([shape("body", 0, 0)]))).toEqual({
    shapes: [],
    bodyEnd: 0,
    lensEnd: 0,
    merge: [],
  });
});

test("at most MAX_SHAPES shapes are kept, bodies first", () => {
  const bodies = Array.from({ length: MAX_SHAPES - 2 }, (_, index) => shape("body", index * 30));
  const lenses = Array.from({ length: 4 }, (_, index) => shape("lens", index * 30));
  const set = arrangeShapes(frame([shape("pill", 0), ...lenses, ...bodies]));
  expect(set.shapes).toEqual([...bodies, ...lenses.slice(0, 2)]);
  expect(set.bodyEnd).toBe(MAX_SHAPES - 2);
  expect(set.lensEnd).toBe(MAX_SHAPES);
  expect(set.merge).toHaveLength(MAX_SHAPES);
});
