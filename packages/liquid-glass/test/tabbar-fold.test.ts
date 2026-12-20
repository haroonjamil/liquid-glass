import { expect, test } from "vite-plus/test";
import { createLensMachine, lensShapes } from "../src/motion/lens";
import { foldShapes } from "../src/react/tabbar-fold";

const bar = { x: 0, y: 0, width: 258, height: 58 };
const slots = [5, 85, 165].map((x) => ({ x, y: 4, width: 88, height: 50 }));
const compact = { x: 100, width: 58 };

function shapesAt(selected: number, progress: number) {
  const machine = createLensMachine({ bar, segments: slots, dpr: 3 }, selected, {
    profile: "tabBar",
  });
  const shapes = lensShapes(machine.advance(0, 0), { bar: "capsule", segment: null, restBar: bar });
  const folded = foldShapes(shapes, bar, slots, selected, compact, progress);
  const of = (role: string) => folded.find((s) => s.role === role)!;
  return { shapes, folded, body: of("body"), pill: of("pill") };
}

test("an expanded bar keeps its shapes", () => {
  const { shapes, folded } = shapesAt(2, 0);
  expect(folded).toEqual(shapes);
});

test("a folded bar is a circle around a centred pill, whichever tab is selected", () => {
  for (const selected of [0, 1, 2]) {
    const { body, pill } = shapesAt(selected, 1);
    expect(body.rect).toEqual({ x: 100, y: 0, width: 58, height: 58 });
    expect(body.radii).toEqual([29, 29, 29, 29]);
    expect(pill.rect.x).toBeCloseTo(105);
    expect(pill.rect.width).toBeCloseTo(48);
  }
});

test("the pill stays inside the bar all the way", () => {
  for (const selected of [0, 1, 2])
    for (let progress = 0; progress <= 1; progress += 0.05) {
      const { body, pill } = shapesAt(selected, progress);
      expect(pill.rect.x - body.rect.x).toBeGreaterThanOrEqual(5 - 1e-6);
      const right = body.rect.x + body.rect.width - pill.rect.x - pill.rect.width;
      expect(right).toBeGreaterThanOrEqual(5 - 1e-6);
    }
});
