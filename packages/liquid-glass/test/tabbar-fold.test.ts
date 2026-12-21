import { expect, test } from "vite-plus/test";
import { createLensMachine, lensShapes } from "../src/motion/lens";
import { createSpring, springTo, stepSpring } from "../src/core/spring";
import { foldShapes, iconOffsets, springAhead } from "../src/react/tabbar-fold";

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

test("the selected pill keeps its end inset through the expansion overshoot", () => {
  const { body, pill } = shapesAt(2, -0.015);
  expect(body.rect.x).toBeCloseTo(-1.5);
  expect(body.rect.width).toBeCloseTo(261);
  expect(body.rect.x + body.rect.width - pill.rect.x - pill.rect.width).toBeCloseTo(5);
});

test("the middle icon stays on the same pixel when flex rounding crosses a half pixel", () => {
  const canvas = { x: 451.5, width: 548, pixels: 548 };
  const { start, travel } = iconOffsets(711.484375, 711.5, canvas, 1, 1);
  expect(start).toBeCloseTo(1, 1);
  expect(travel).toBe(1);
  expect(Math.abs(start - travel)).toBeLessThan(0.02);
});

test("the right icon lands on the compact pixel at 125% display scaling", () => {
  // Adjacent viewport widths put the compact icon at 942.5 and 943.5 device pixels.
  // The second position comes back from getBoundingClientRect just below the tie.
  const canvas = { x: 494, width: 548, pixels: 685 };
  const even = iconOffsets(834.66875, 754, canvas, 1, 1.25);
  const odd = iconOffsets(835.46875, Math.fround(754.8), { ...canvas, x: 494.8 }, 1, 1.25);
  expect(1043 + even.travel * 1.25).toBeCloseTo(943);
  expect(1044 + odd.travel * 1.25).toBeCloseTo(944);
  expect(1043 + even.start * 1.25).toBeCloseTo(618 + (834.66875 - 494) * 1.25);
});

test("the right icon meets the glass when a 603 pixel canvas paints into 602 pixels", () => {
  const canvas = { x: 494.176, width: 548, pixels: 603 };
  const { start } = iconOffsets(834.844, 754.176, canvas, 1, 1.1);
  expect(918 + start * 1.1).toBeCloseTo(544 + (834.844 - canvas.x) * 1.1 * (602 / 603));
});

test("a folding icon meets the painted canvas and the compact CSS icon at fractional scales", () => {
  for (const dpr of [1, 1.25, 1.375, 2]) {
    const canvas = { x: 451.5, width: 544, pixels: 544 * dpr };
    for (const left of [630.828125, 711.484375, 792.15625]) {
      const { start, travel } = iconOffsets(left, 711.5, canvas, 1, dpr);
      const native = Math.round(left * dpr);
      expect(native + start * dpr).toBeCloseTo(Math.round(451.5 * dpr) + (left - 451.5) * dpr);
      expect(native + travel * dpr).toBeCloseTo(Math.round(711.5 * dpr));
    }
  }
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

test("the 62px tab bar folds into concentric circles with the default four-point inset", () => {
  const bounds = { x: 0, y: 0, width: 360, height: 62 };
  const columns = [4, 90, 176, 262].map((x) => ({ x, y: 4, width: 94, height: 54 }));
  const machine = createLensMachine({ bar: bounds, segments: columns, dpr: 3 }, 0, {
    profile: "tabBar",
  });
  const shapes = lensShapes(machine.advance(0, 0), {
    bar: "capsule",
    segment: null,
    restBar: bounds,
  });
  const folded = foldShapes(shapes, bounds, columns, 0, { x: 149, width: bounds.height }, 1);
  expect(folded.find((s) => s.role === "body")?.rect).toEqual({
    x: 149,
    y: 0,
    width: 62,
    height: 62,
  });
  const pill = folded.find((s) => s.role === "pill")!.rect;
  expect(pill).toMatchObject({ x: 153, y: 4, height: 54 });
  expect(pill.width).toBeCloseTo(pill.height);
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

test("folding during a selection change leaves no sideways motion in the compact pill", () => {
  const { shapes } = shapesAt(0, 0);
  const result = foldShapes(shapes, bar, slots, 2, compact, 1);
  const pill = result.find((s) => s.role === "pill")!.rect;
  expect(pill.x + pill.width / 2).toBe(compact.x + compact.width / 2);
});

test("looking ahead finds where the fold's spring will be and leaves it where it is", () => {
  const spring = createSpring(0);
  springTo(spring, 1, { dampingRatio: 0.9, response: 0.38, clamp: true });
  stepSpring(spring, 0.05);
  const { value, velocity } = spring;
  const ahead = springAhead(spring, 12.5);
  expect(spring).toMatchObject({ value, velocity, active: true });
  stepSpring(spring, 0.0125);
  expect(ahead).toBe(spring.value);
  expect(ahead).toBeGreaterThan(value);
});

test("a resting spring is where it will be", () => {
  const spring = createSpring(1);
  expect(springAhead(spring, 12.5)).toBe(1);
  springTo(spring, 0, { dampingRatio: 0.8, response: 0.42 });
  expect(springAhead(spring, 0)).toBe(1);
});
