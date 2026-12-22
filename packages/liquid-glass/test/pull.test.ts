import { expect, test } from "vite-plus/test";
import { createPressMachine, pressShapes } from "../src/motion/press";
import { createLensMachine, lensRoom, lensShapes } from "../src/motion/lens";
import { createMorph, morphFrame } from "../src/motion/menu";
import { createHighlightMachine } from "../src/motion/highlight";
import { createSwitchMachine } from "../src/motion/switch";

const layout = {
  bar: { x: 0, y: 0, width: 258, height: 58 },
  segments: [5, 85, 165].map((x) => ({ x, y: 4, width: 88, height: 50 })),
  dpr: 2,
};

test("a pill keeps round ends through a pull, an axis change and recoil", () => {
  const button = createPressMachine();
  button.size(50, 44);
  const step = () => {
    const frame = button.advance(1 / 60);
    const { width, height } = frame.body;
    const [shape] = pressShapes(frame, [22, 22, 22, 22]);
    for (const radius of shape.radii) expect(radius).toBeCloseTo(Math.min(width, height) / 2);
    return frame.body;
  };
  button.press();
  button.move({ x: 25, y: 400 });
  for (let i = 0; i < 60; i++) step();
  const tall = step();
  expect(tall.height).toBeGreaterThan(tall.width);
  button.move({ x: 400, y: 22 });
  for (let i = 0; i < 60; i++) step();
  const wide = step();
  expect(wide.width).toBeGreaterThan(wide.height);
  button.release();
  for (let i = 0; i < 120; i++) step();
  expect(step()).toEqual({ x: 0, y: 0, width: 50, height: 44 });
});

test("a vertical pull preserves custom corner proportions on buttons and bars", () => {
  const { width, height } = layout.bar;
  const corners = [0, 10, 20, 29] as const;
  const button = createPressMachine();
  button.size(width, height);
  button.press();
  button.move({ x: width / 2, y: 400 });
  const frame = button.advance(0.1);
  expect(frame.body.height).toBeGreaterThan(height * frame.scale);
  const bar = createLensMachine(layout, 0, { profile: "tabBar" }).advance(0, 0);
  const expected = corners.map((r) => r * (frame.body.height / height));
  expect(pressShapes(frame, corners)[0]?.radii).toEqual(expected);
  expect(
    lensShapes({ ...bar, bar: frame.body }, { bar: corners, segment: null, restBar: layout.bar })[0]
      ?.radii,
  ).toEqual(expected);
});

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
    settle();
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
    // The anchor can travel to the platter boundary (half a pill from the end).
    const edge = held.bar.x + ((258 - 44) * held.bar.width) / 258;
    expect(held.lens.x + held.lens.width / 2).toBeCloseTo(edge, 0);
    expect(held.lens.x + held.lens.width).toBeLessThan(258 + room.overhang);
    machine.release(false, now);
    run();
    expect(run()).toMatchObject({ bar: layout.bar, pill: layout.segments[2], moving: false });
  });

  test(`switch holds its resisted offset but loses strain when stationary at ${hz} Hz`, () => {
    const machine = createSwitchMachine(false);
    machine.layout({ width: 54, travel: 18, rtl: false });
    machine.press(18, 0);
    machine.drag(160);
    for (let i = 1; i <= hz * 3; i++) machine.advance(1 / hz, (i * 1000) / hz);
    const held = machine.advance(0, 3000);
    expect(held.offset).toBeCloseTo(18 + 12 * (1 - 1 / (1 + (0.55 * (160 - 18 - 18)) / 12)));
    expect(held.stretch).toBe(0);
    expect(held.moving).toBe(false);
    machine.release(false, 3000);
    for (let i = 1; i <= hz; i++) machine.advance(1 / hz, 3000 + (i * 1000) / hz);
    expect(machine.advance(0, 4000)).toMatchObject({ stretch: 0, offset: 0, moving: false });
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

test("the lens reserves height for vertical motion independently of horizontal travel", () => {
  const room = lensRoom(layout, "tabBar", 900);
  expect(room.overhangY).toBeLessThan(room.overhang / 2);
  expect(lensRoom(layout, "tabBar").overhangY).toBeGreaterThan(room.overhangY);
  expect(lensRoom(layout, "segmented").overhangY).toBeLessThan(room.overhangY);
});

for (const hz of [30, 60, 120]) {
  test(`lens room contains the vertical extremes through pulls and reversals at ${hz} Hz`, () => {
    for (const profile of ["segmented", "tabBar"] as const) {
      for (const [width, height, count] of [
        [40, 32, 1],
        [62, 62, 1],
        [110, 40, 2],
        [120, 44, 2],
        [191, 62, 2],
        [213, 48, 3],
        [320, 32, 4],
        [430, 80, 5],
        [800, 160, 3],
      ] as const) {
        const bar = { x: 0, y: 0, width, height };
        const segments = Array.from({ length: count }, (_, i) => ({
          x: (i * width) / count + 2,
          width: width / count - 4,
          y: 2 + i,
          height: height - 4 - i,
        }));
        const measured = { bar, segments, dpr: 3 };
        for (const travel of [480, 900, 1400, Infinity]) {
          const machine = createLensMachine(measured, 0, { profile });
          const room = lensRoom(measured, profile, travel);
          const distance = Math.min(travel, 100000);
          let now = 0;
          let past = 0;
          const step = (ms: number) => {
            const end = now + ms;
            while (now < end) {
              const frame = machine.advance(1 / hz, (now += 1000 / hz));
              for (const r of [frame.bar, frame.pill, frame.lens, frame.hoverPill])
                if (r) past = Math.max(past, -r.y, r.y + r.height - height);
            }
          };
          machine.hover(count - 1);
          step(200);
          for (const hold of [40, 160, 300]) {
            const origin = { x: width / count / 2, y: height / 2 };
            machine.press(0, origin, now);
            for (const [x, y] of [
              [0, 1],
              [0, -1],
              [1, 0],
              [-1, 0],
              [1, 1],
              [-1, -1],
              [-1, 1],
              [1, -1],
            ] as const) {
              machine.move({ x: origin.x + distance * x, y: origin.y + distance * y });
              step(hold);
            }
            machine.release(false, now);
            step(hold);
          }
          step(1000);
          expect(past).toBeLessThanOrEqual(room.overhangY);
        }
      }
    }
  });
}
