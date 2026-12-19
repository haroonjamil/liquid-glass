import { expect, test } from "vite-plus/test";
import { createPressMachine, pressShapes } from "../src/motion/press";
import { createLensMachine, lensRoom } from "../src/motion/lens";
import { createMorph, morphFrame } from "../src/motion/menu";
import { createHighlightMachine } from "../src/motion/highlight";
import { createSwitchMachine } from "../src/motion/switch";

const layout = {
  bar: { x: 0, y: 0, width: 258, height: 58 },
  segments: [5, 85, 165].map((x) => ({ x, y: 4, width: 88, height: 50 })),
  dpr: 2,
};

for (const hz of [60, 120]) {
  test(`a flex control pulls, reverses and recoils at ${hz} Hz`, () => {
    const button = createPressMachine();
    button.size(90, 70);
    const step = () => button.advance(1 / hz);
    const settle = () => {
      for (let i = 0; i < hz; i++) step();
      return step();
    };
    const rest = step();
    button.press();
    const held = settle();
    expect(held.body.width).toBeCloseTo(106);
    expect(held.body.height).toBeCloseTo(82.44, 1);
    button.move({ x: 400, y: 35 });
    const pulled = settle();
    expect(pulled.moving).toBe(false);
    expect(pulled.body.width).toBeGreaterThan(held.body.width + 10);
    expect(pulled.body.height).toBeLessThan(held.body.height);
    expect(pulled.body.x).toBeGreaterThan(held.body.x);
    expect(pressShapes(pulled, [35, 35, 35, 35])[0]).toMatchObject({
      rect: pulled.body,
      stretchLabels: true,
    });
    button.move({ x: -310, y: 35 });
    expect(button.advance(0)).toEqual({ ...pulled, moving: true });
    const other = settle();
    expect(other.body.x + other.body.width).toBeCloseTo(90 - pulled.body.x);
    button.release();
    let rebound = 0;
    for (let i = 0; i < hz / 2; i++) {
      const r = step().body;
      rebound = Math.max(rebound, r.x + r.width / 2 - 45);
    }
    expect(rebound).toBeGreaterThan(0.5);
    expect(settle()).toEqual(rest);
  });

  test(`pulling the bar carries the selected icon and lens together at ${hz} Hz`, () => {
    const machine = createLensMachine(layout, 2, { profile: "tabBar" });
    const room = lensRoom(layout, "tabBar");
    machine.press(2, { x: 209, y: 29 }, 0);
    machine.move({ x: 1200, y: 29 });
    let now = 0;
    const run = () => {
      let frame = machine.advance(0, now);
      for (let i = 0; i < hz; i++) frame = machine.advance(1 / hz, (now += 1000 / hz));
      return frame;
    };
    const held = run();
    expect(held.bar.width).toBeGreaterThan(290);
    expect(held.bar.height).toBeLessThan(58 * 1.06);
    const icon = held.bar.x + (209 * held.bar.width) / 258;
    expect(held.lens.x + held.lens.width / 2).toBeCloseTo(icon);
    expect(held.lens.x + held.lens.width).toBeLessThan(258 + room.overhang);
    machine.release(false, now);
    expect(run()).toMatchObject({ bar: layout.bar, pill: layout.segments[2], moving: false });
  });

  test(`switch stays elongated beyond a stop until cancelled at ${hz} Hz`, () => {
    const machine = createSwitchMachine(false);
    machine.layout({ width: 54, travel: 18, rtl: false });
    machine.press(18, 0);
    machine.drag(160);
    for (let i = 1; i <= hz; i++) machine.advance(1 / hz, (i * 1000) / hz);
    const held = machine.advance(0, 1000);
    expect(held.stretch).toBeGreaterThan(0.04);
    expect(held.moving).toBe(false);
    machine.release(false, 1000);
    for (let i = 1; i <= hz; i++) machine.advance(1 / hz, 1000 + (i * 1000) / hz);
    expect(machine.advance(0, 2000)).toMatchObject({ stretch: 0, offset: 0, moving: false });
  });
}

test("a pull never moves the segmented track or commits on cancellation", () => {
  const machine = createLensMachine(layout, 0, { profile: "segmented" });
  machine.press(0, { x: 49, y: 29 }, 0);
  machine.move({ x: 600, y: 130 });
  for (let i = 1; i <= 120; i++) machine.advance(1 / 120, (i * 1000) / 120);
  const held = machine.advance(0, 1000);
  expect(held.bar).toEqual(layout.bar);
  expect(held.lens.x + held.lens.width / 2).toBeGreaterThan(209);
  expect(machine.release(false, 1000)).toBe(0);
});

test("a menu inherits both axes of a pulled trigger without a jump", () => {
  const pressed = { x: 7, y: -11, width: 96, height: 55 };
  const frame = morphFrame(createMorph(), {
    panel: { x: 0, y: 0, width: 240, height: 320 },
    button: { x: 40, y: 20, width: 90, height: 44 },
    pressed,
    seedless: false,
    side: "bottom",
    radius: 28,
  });
  expect(frame.button).toEqual({ ...pressed, x: 47, y: 9 });
  expect(frame.buttonScale).toBeCloseTo(96 / 90);
  expect(frame.buttonScaleY).toBeCloseTo(55 / 44);
});

test("reduced motion clears both axes even mid-pull", () => {
  let reduced = false;
  const machine = createPressMachine({ reducedMotion: () => reduced });
  machine.size(80, 40);
  const rest = machine.advance(0).body;
  machine.press();
  machine.move({ x: -300, y: 200 });
  expect(machine.advance(0.08).body).not.toEqual(rest);
  reduced = true;
  expect(machine.advance(0).body).toEqual(rest);
  machine.release();
  expect(machine.advance(0.1).body).toEqual(rest);
});

test("a moving highlight reaches toward the next tool without passing it", () => {
  const machine = createHighlightMachine();
  const box = { x: 0, y: 0, width: 28, height: 28 };
  machine.target(box, 1);
  machine.advance(1);
  machine.target({ ...box, x: 72 }, 2);
  const mid = machine.advance(0.04).rect;
  expect(mid.width).toBeGreaterThan(28);
  expect(mid.x + mid.width).toBeLessThan(100);
  expect(machine.advance(1).rect).toEqual({ ...box, x: 72 });
});
