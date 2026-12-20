import { expect, test } from "vite-plus/test";
import { contentBlur, createMorph, morphFrame, retarget, stepMorph } from "../src/motion/menu";

const geometry = {
  panel: { x: 0, y: 0, width: 256, height: 532 },
  button: { x: 212, y: 0, width: 44, height: 44 },
  side: "bottom",
  radius: 32,
  seedless: false,
} as const;

for (const hz of [60, 120]) {
  test(`select rows stay fixed through the opening rebound at ${hz} Hz`, () => {
    const motion = createMorph();
    retarget(motion, true, false);
    const select = { ...geometry, listbox: true };
    let overshoot = false;
    for (let i = 1; i <= hz; i++) {
      stepMorph(motion, 1 / hz);
      const frame = morphFrame(motion, select);
      if (i === hz / 10) expect(frame.contentScale).toBeGreaterThan(1);
      if (i < hz / 5) continue;
      if (frame.panel.width > geometry.panel.width) overshoot = true;
      expect(frame.contentScale).toBe(1);
      expect(Math.abs(frame.shift.x) + Math.abs(frame.shift.y)).toBe(0);
    }
    expect(overshoot).toBe(true);
  });

  test(`menu leaves the trigger as a drop, overshoots, then settles at ${hz} Hz`, () => {
    const motion = createMorph();
    const frame = () => morphFrame(motion, geometry);
    retarget(motion, true, false);
    expect(frame().button).toEqual(geometry.button);
    const step = (seconds: number) => {
      for (let i = 0; i < Math.round(hz * seconds); ++i) stepMorph(motion, 1 / hz);
      return frame();
    };
    const drop = step(0.1);
    expect(drop.panel.y).toBeGreaterThan(66);
    expect(drop.panel.width).toBeGreaterThan(135);
    expect(drop.panel.width).toBeLessThan(180);
    expect(drop.corner).toBeCloseTo(drop.panel.width / 2);
    const peak = step(0.15);
    expect(peak.panel.width).toBeGreaterThan(260);
    expect(peak.panel.width).toBeLessThan(266);
    expect(step(1).panel).toEqual(geometry.panel);
    expect(frame().corner).toBe(32);
    expect(frame().contentAlpha).toBe(1);
    expect(stepMorph(motion, 1 / hz)).toBe(false);
    retarget(motion, false, false);
    const closing = step(0.1);
    expect(closing.contentAlpha).toBeLessThan(0.05);
    expect(closing.panel.y).toBeGreaterThan(45);
    expect(step(1).button).toEqual(geometry.button);
  });

  test(`the two glass bodies are connected throughout lift-off at ${hz} Hz`, () => {
    const motion = createMorph();
    retarget(motion, true, false);
    for (let i = 0; i < hz / 10; i++) {
      stepMorph(motion, 1 / hz);
      const { panel, button, corner } = morphFrame(motion, geometry);
      const dx = panel.x + panel.width / 2 - button.x - button.width / 2;
      const dy = panel.y + corner - button.y - button.height / 2;
      expect(Math.hypot(dx, dy)).toBeLessThan(corner + button.height / 2);
    }
  });
}
test("a reversal keeps the drop's position and velocity", () => {
  const motion = createMorph();
  retarget(motion, true, false);
  stepMorph(motion, 0.095);
  const at = morphFrame(motion, geometry);
  const velocity = motion.open.velocity;
  retarget(motion, false, false);
  expect(morphFrame(motion, geometry)).toEqual(at);
  expect(motion.open.velocity).toBe(velocity);
  stepMorph(motion, 0.05);
  const returning = morphFrame(motion, geometry);
  retarget(motion, true, false);
  expect(morphFrame(motion, geometry)).toEqual(returning);
});
test("reduced motion goes straight to the final geometry", () => {
  const motion = createMorph();
  retarget(motion, true, true);
  expect(stepMorph(motion, 0.016)).toBe(false);
  expect(morphFrame(motion, geometry)).toMatchObject({
    panel: geometry.panel,
    corner: 32,
    contentAlpha: 1,
    iconAlpha: 0,
    blur: 0,
  });
  retarget(motion, false, true);
  expect(morphFrame(motion, geometry)).toMatchObject({
    button: geometry.button,
    iconAlpha: 1,
    contentAlpha: 0,
  });
});
test("a context menu grows from its point and has no button", () => {
  const motion = createMorph();
  const point = { x: 33, y: 100, width: 0, height: 0 };
  const from = { ...geometry, button: point, seedless: true };
  expect(morphFrame(motion, from).panel).toEqual(point);
  retarget(motion, true, false);
  stepMorph(motion, 0.1);
  expect(morphFrame(motion, from).merge).toBe(0);
});

test("opening content blurs in whole pixels, a few distinct radii over the fade", () => {
  expect(contentBlur(3.4, 0.2)).toBe("blur(3px)");
  expect(contentBlur(1.6, 0.5)).toBe("blur(2px)");
  expect(contentBlur(0.49, 0.9)).toBe("");
  // Not yet visible: nothing to blur.
  expect(contentBlur(3.4, 0)).toBe("");
  const motion = createMorph();
  retarget(motion, true, false);
  const radii = new Set<string>();
  for (let i = 1; i <= 120; i++) {
    stepMorph(motion, 1 / 120);
    const frame = morphFrame(motion, geometry);
    radii.add(contentBlur(frame.blur, frame.contentAlpha));
  }
  expect([...radii].every((filter) => /^(blur\(\dpx\))?$/.test(filter))).toBe(true);
  expect(radii.size).toBeLessThanOrEqual(5);
  expect(radii.has("")).toBe(true);
});
