import { expect, test } from "vite-plus/test";
import { createLensLift } from "../src/motion/lift";
import { createMorph, retarget, stepMorph } from "../src/motion/menu";
import { createSliderMachine } from "../src/motion/slider";
import { createSwitchMachine } from "../src/motion/switch";
import { createLensMachine } from "../src/motion/lens";
import { tabAt } from "../src/motion/selection";
import { resolveMaterial } from "../src/core/material";

// Independent closed-form samples from UiUi 7d42952 LiquidLensView::retarget.
// The initial velocity is .032*(2π/.27)^2. Only size receives the negative
// .016*(2π/.5)^2 kick at 220 ms. Material opacity is clamped after integration.
const samples = [
  [25, 0.422056147, 0.422056147],
  [50, 0.761171039, 0.761171039],
  [100, 1.091551008, 1],
  [150, 1.110199488, 1],
  [220, 1.022041436, 1],
  [320, 0.463609609, 0.526364988],
  [420, 0.063968243, 0.174674646],
  [520, -0.046712957, 0.049876289],
] as const;
for (const rate of [0, 60, 120, 165]) {
  test(`small lens geometry and opacity at ${rate || "sparse"} Hz`, () => {
    for (const [ms, size, material] of samples) {
      const lift = createLensLift(true);
      lift.press(0);
      lift.release(12);
      if (rate) for (let t = 12 + 1000 / rate; t < ms; t += 1000 / rate) lift.advance(t);
      lift.advance(ms);
      expect(lift.expansion).toBeCloseTo(size, 8);
      expect(lift.progress).toBeCloseTo(material, 8);
    }
  });
}

test("a fresh grab cancels a stale hang timer, and a reversal keeps its presentation", () => {
  const lift = createLensLift(true);
  lift.press(0);
  lift.release(20);
  lift.press(180);
  lift.advance(320);
  expect(lift.raised).toBe(true);
  lift.release(320);
  lift.advance(500);
  const size = lift.expansion;
  lift.press(500);
  expect(lift.expansion).toBe(size);
  lift.advance(550);
  expect(lift.expansion).toBeGreaterThan(size);
});

test("a long tab jump stays lifted until it comes within eight points", () => {
  const segments = [0, 500].map((x) => ({ x, y: 4, width: 80, height: 54 }));
  const machine = createLensMachine(
    { segments, bar: { x: 0, y: 0, width: 580, height: 62 }, dpr: 2 },
    0,
  );
  machine.press(1, { x: 540, y: 31 }, 0);
  machine.release(true, 10);
  expect(machine.advance(0.25, 250).lift).toBeCloseTo(
    1 - (1 + 2 * Math.PI) * Math.exp(-2 * Math.PI),
    8,
  );
  machine.advance(0.1, 350);
  expect(machine.advance(0.1, 450).lift).toBeLessThan(0.6);
});

test("a switch drag must pass a new 25-point threshold after each reversal", () => {
  const m = createSwitchMachine(false);
  m.layout({ width: 63, travel: 22, rtl: false });
  m.press(28, 0);
  m.drag(54);
  expect(m.advance(0.1, 100).on).toBe(true);
  m.drag(29);
  expect(m.advance(0.1, 200).on).toBe(true);
  m.drag(28);
  expect(m.release(true, 300)).toBe(false);
});

test("slider release projects from the displayed value only beyond ten points", () => {
  for (const rtl of [true, false]) {
    const machine = createSliderMachine();
    machine.advance(0, 0, 40);
    machine.press(0, rtl);
    const frame = machine.advance(0.1, 100, 100);
    expect(machine.project(100, 200, 237)).toBeNull();
    expect(machine.project(rtl ? -200 : 200, 200, 237)).toBeCloseTo(
      frame.position / 200 + 19.8 / 237,
      8,
    );
    expect(machine.project(rtl ? 5000 : -5000, 200, 237)).toBe(0);
  }
});

test("menu kick, blur and merge retarget on the same timeline even across missed frames", () => {
  const sparse = createMorph();
  const dense = createMorph();
  for (const opening of [true, false, true]) {
    for (const m of [sparse, dense]) retarget(m, opening, false);
    stepMorph(sparse, 0.26);
    for (let i = 0; i < 26; i++) stepMorph(dense, 0.01);
    for (const key of ["open", "kick", "groupKick", "round", "scale", "union"] as const) {
      expect(dense[key].value).toBeCloseTo(sparse[key].value, 6);
      expect(dense[key].velocity).toBeCloseTo(sparse[key].velocity, 5);
    }
  }
});

test("regular and clear glass have different circular profiles, capped at 20 and 60 points", () => {
  const material = (height: number, kind: "clear" | "regular") =>
    resolveMaterial({ kind, width: 320, height, appearance: "light", tint: null });
  expect(material(40, "regular")).toMatchObject({ bezel: 10, pull: 1, falloff: 0 });
  expect(material(40, "clear").bezel).toBeCloseTo(14.4);
  expect(material(40, "clear").pull).toBe(1.3);
  for (const kind of ["clear", "regular"] as const) {
    expect(material(160, kind)).toMatchObject({ bezel: 20, pull: 0.75 });
  }
});

test("the selected tab wins each overlapping hit region, including in RTL", () => {
  for (const positions of [
    [4, 90, 176],
    [176, 90, 4],
  ]) {
    const row = positions.map((x) => ({ x, y: 4, width: 94, height: 54 }));
    expect(tabAt(row, 1, 94)).toBe(1);
    expect(tabAt(row, 1, 180)).toBe(1);
    expect(tabAt(row, 1, 270)).toBe(-1);
  }
});

test("unbounded slider travel and projection use the same normalized distance past the rail", () => {
  const machine = createSliderMachine();
  const size = { width: 37, height: 24 };
  machine.advance(0, 0, 200, 0, size, 200);
  machine.press(0);
  const frame = machine.advance(1, 1000, 200, 23.7, size, 200);
  expect(frame.pull).toBeCloseTo(12 * (1 - 1 / (1 + (0.55 * 23.7) / 12)), 4);
  expect(machine.project(-500, 200, 237)).toBeCloseTo(1.1 - 49.5 / 237, 5);
});
