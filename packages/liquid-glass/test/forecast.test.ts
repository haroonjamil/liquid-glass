import { expect, test } from "vite-plus/test";
import { createSpring, springTo, stepSpring } from "../src/core/spring";
import { createPressMachine } from "../src/motion/press";
import { createSliderMachine } from "../src/motion/slider";
import { createSwitchMachine } from "../src/motion/switch";
import { forecast, forecastSprings, lookAhead } from "../src/scene/ios/forecast";

const tick = 1 / 120;

test("springs are run ahead to rest and put back where they were", () => {
  const spring = createSpring(0);
  springTo(spring, 1, { dampingRatio: 0.9, response: 0.38, clamp: true });
  stepSpring(spring, 0.05);
  const before = { ...spring };
  const ahead = forecastSprings([spring], () => spring.value);
  expect(spring).toEqual(before);
  expect(ahead.at(-1)).toEqual({ value: 1, moving: false });
  for (const { value } of ahead) {
    stepSpring(spring, tick);
    expect(value).toBeCloseTo(spring.value, 10);
  }
});

test("a spring at rest has one frame ahead of it", () => {
  const spring = createSpring(1);
  expect(forecastSprings([spring], () => spring.value)).toEqual([{ value: 1, moving: false }]);
});

test("a machine that throws is put back all the same", () => {
  let restored = 0;
  const machine = { save: () => () => (restored += 1) };
  expect(() =>
    forecast(machine, () => {
      throw new Error("no");
    }),
  ).toThrow("no");
  expect(restored).toBe(1);
});

test("the frames ahead are worked out once, and only when asked for", () => {
  let made = 0;
  const ahead = lookAhead("key", () => {
    made += 1;
    return [1, 2];
  });
  const plan = ahead.plan((n) => ({ opacity: String(n) }));
  expect(plan.key).toBe("key");
  expect(made).toBe(0);
  expect(plan.frames()).toEqual([{ opacity: "1" }, { opacity: "2" }]);
  expect(ahead.frames()).toEqual([1, 2]);
  expect(made).toBe(1);
});

/** Every machine that plays ahead: it has to end up exactly as it was, whatever it keeps. */
const machines = {
  press: () => {
    const machine = createPressMachine();
    machine.size(160, 44);
    return {
      machine,
      down: () => machine.press({ x: 20, y: 20 }),
      up: () => machine.release(),
      advance: (dt: number) => machine.advance(dt),
    };
  },
  switch: () => {
    const machine = createSwitchMachine(false);
    machine.layout({ width: 63, travel: 20, rtl: false, thumbSize: { width: 39, height: 24 } });
    return {
      machine,
      down: () => machine.press(10, 0),
      up: () => void machine.release(true, 60),
      advance: (dt: number, now: number) => machine.advance(dt, now),
    };
  },
  slider: () => {
    const machine = createSliderMachine();
    let position = 40;
    return {
      machine,
      down: () => {
        machine.press(0);
        position = 160;
      },
      up: () => machine.release(60),
      advance: (dt: number, now: number) => machine.advance(dt, now, position),
    };
  },
};

test.each(Object.entries(machines))("a %s runs ahead without a trace", (_, make) => {
  const { machine, down, up, advance } = make();
  let now = 0;
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i += 1) advance(tick, (now += tick * 1000));
  };
  run(2);
  for (const input of [down, up]) {
    const before = machine.revision;
    input();
    expect(machine.revision).not.toBe(before);
    run(5);
    const revision = machine.revision;
    const ahead = forecast(machine, (dt, elapsed) => advance(dt, now + elapsed * 1000));
    expect(ahead.length).toBeGreaterThan(5);
    expect(machine.revision).toBe(revision);
    // What it said is what it does.
    for (const [i, frame] of ahead.slice(0, 40).entries()) {
      const at = now + (i + 1) * tick * 1000;
      expect(advance(tick, at)).toEqual(frame);
    }
    now += Math.min(40, ahead.length) * tick * 1000;
  }
});
