import { expect, test } from "vite-plus/test";
import {
  INSTANCE_FLOATS,
  KIND_BITMAP,
  KIND_BOX,
  KIND_SHADOW,
  type Run,
} from "../src/render/display-list";
import { visibleRuns } from "../src/render/painter";
import type { Box } from "../src/render/rect";

interface Quad {
  readonly y: number;
  readonly kind?: number;
  readonly opacity?: number;
  readonly scroller?: number;
  /** Sigma, spread, x and y of a shadow. */
  readonly shadow?: readonly [number, number, number, number];
}

/** Instance data of 100 × 100 quads, one under the other or wherever they say. */
function instances(quads: readonly Quad[]): Float32Array {
  const data = new Float32Array(quads.length * INSTANCE_FLOATS);
  for (const [index, quad] of quads.entries()) {
    const o = index * INSTANCE_FLOATS;
    data.set([0, quad.y, 100, 100], o);
    data.set(quad.shadow ?? [0, 0, 0, 0], o + 12);
    data[o + 20] = quad.kind ?? KIND_BITMAP;
    data[o + 22] = quad.scroller ?? 0;
    data[o + 23] = quad.opacity ?? 1;
  }
  return data;
}

const still = new Float32Array(8);
const VIEW: Box = [0, 200, 100, 400];
const visible = (
  runs: readonly Run[],
  quads: readonly Quad[],
  { scroll = still, scale = 1, region = VIEW, marked = false } = {},
) => visibleRuns(runs, instances(quads), scroll, scale, region, marked);

test("only the items that reach the region are drawn", () => {
  const column = [0, 100, 200, 300, 400, 500].map((y) => ({ y: y * 1.5 }));
  // 0–100, 150–250, 300–400, 450–550, …
  expect(visible([{ start: 0, count: 6, page: 0 }], column)).toEqual([
    { start: 1, count: 2, page: 0 },
  ]);
  expect(visible([{ start: 0, count: 1, page: 0 }], column)).toEqual([]);
});

test("where an item is counts the scroll and the scale", () => {
  const quads = [{ y: 0 }, { y: 0, scroller: 1 }];
  const runs = [{ start: 0, count: 2, page: 0 }];
  const scroll = Float32Array.of(0, 0, 0, 0, 0, 250, 0, 0);
  expect(visible(runs, quads, { scroll })).toEqual([{ start: 1, count: 1, page: 0 }]);
  // At three device px each, the first ends at 300.
  expect(visible(runs, quads, { scale: 3 })).toEqual([{ start: 0, count: 2, page: 0 }]);
});

test("draws are joined across the pages of items that miss the region", () => {
  const runs = [
    { start: 0, count: 1, page: 0 },
    { start: 1, count: 1, page: 4 },
    { start: 2, count: 1, page: 0 },
  ];
  expect(visible(runs, [{ y: 210 }, { y: 900 }, { y: 290 }])).toEqual([
    { start: 0, count: 3, page: 0 },
  ]);
  // One that shows needs its own page, and paint order stays.
  expect(visible(runs, [{ y: 210 }, { y: 250 }, { y: 290 }])).toEqual(runs);
});

test("a box or shadow needs no page, and takes one a later picture needs", () => {
  const runs = [
    { start: 0, count: 2, page: -1 },
    { start: 2, count: 1, page: 4 },
  ];
  const quads = [{ y: 210, kind: KIND_BOX }, { y: 220, kind: KIND_BOX }, { y: 230 }];
  expect(visible(runs, quads)).toEqual([{ start: 0, count: 3, page: 4 }]);
  expect(visible(runs, quads.slice(0, 2).concat({ y: 900, kind: KIND_BOX }))).toEqual([
    { start: 0, count: 2, page: -1 },
  ]);
});

test("a shadow counts as far as it is drawn", () => {
  const runs = [{ start: 0, count: 1, page: -1 }];
  const shadow = (y: number) => [{ y, kind: KIND_SHADOW, shadow: [10, 5, 0, 20] as const }];
  // 3 sigma, the spread and the offset: 55 px beyond its box, and a px more to blend the edge.
  expect(visible(runs, shadow(50))).toEqual(runs);
  expect(visible(runs, shadow(40))).toEqual([]);
  expect(visible(runs, shadow(450))).toEqual(runs);
  expect(visible(runs, shadow(460))).toEqual([]);
});

test("transparent items and items of other scrollers are left out", () => {
  const runs = [{ start: 0, count: 2, page: 0 }];
  expect(visible(runs, [{ y: 210, opacity: 0 }, { y: 220 }])).toEqual([
    { start: 1, count: 1, page: 0 },
  ]);
  const scroll = Float32Array.of(0, 0, 0, 0, 0, 0, 1, 0);
  expect(visible(runs, [{ y: 210 }, { y: 220, scroller: 1 }], { scroll, marked: true })).toEqual([
    { start: 1, count: 1, page: 0 },
  ]);
});
