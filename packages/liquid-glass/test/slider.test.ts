import { expect, test } from "vite-plus/test";
import { createSliderMachine } from "../src/motion/slider";
import { thumbLensRect, thumbShapes } from "../src/motion/thumb";

const size = { width: 37, height: 24 };

function sliderAt(hz: number) {
  const slider = createSliderMachine();
  let now = 0;
  const advance = (position: number, excess = 0) => {
    now += 1000 / hz;
    return slider.advance(1 / hz, now, position, excess);
  };
  return {
    advance,
    press: (rtl = false) => slider.press(now, rtl),
    release: () => slider.release(now),
  };
}

for (const hz of [60, 120]) {
  test(`drag weight controls follow speed and settles at the same value at ${hz} Hz`, () => {
    const sample = (weight?: number, touch = false) => {
      const machine = createSliderMachine();
      const dt = 1 / hz;
      let now = 0;
      machine.advance(dt, now, 0);
      machine.press(now, false, touch, weight);
      const tick = () => machine.advance(dt, (now += dt * 1000), 100);
      for (let i = 1; i < hz / 10; i++) tick();
      const position = tick().position;
      machine.release(now);
      for (let i = 0; i < hz * 3; i++) tick();
      expect(tick()).toMatchObject({ position: 100, moving: false });
      return position;
    };
    expect(sample(0)).toBe(100);
    expect(sample(0.5)).toBeGreaterThan(sample(1));
    expect(sample(1)).toBe(sample());
    expect(sample(1.5, true)).toBeLessThan(sample(1));
    expect(sample(1.5, true)).toBe(sample(1.5));
    expect(sample(3)).toBe(sample(2));
    expect(sample(NaN, true)).toBe(100);
  });

  test(`native touch pins slider travel to each sample through a reversal at ${hz} Hz`, () => {
    const slider = createSliderMachine();
    const dt = 1 / hz;
    let now = 0;
    slider.advance(dt, now, 0);
    slider.press(now, false, true);
    for (const px of [0, 40, 100, 160, 190, 80, 20]) {
      now += dt * 1000;
      expect(slider.advance(dt, now, px).position).toBe(px);
    }
    slider.release(now);
    for (let i = 0; i < hz; i++) {
      now += dt * 1000;
      expect(slider.advance(dt, now, 20).position).toBe(20);
    }
  });

  test(`slider lifts quickly, then returns more slowly at ${hz} Hz`, () => {
    const slider = sliderAt(hz);
    const rest = slider.advance(40);
    expect(thumbShapes(size, rest, false, "slider")).toEqual([]);
    expect(slider.advance(80).moving).toBe(false);
    slider.press();
    let frame = rest;
    for (let i = 0; i < hz / 10; i++) frame = slider.advance(80);
    expect(frame.progress).toBeGreaterThan(0.9);
    for (let i = 0; i < hz; i++) frame = slider.advance(80);
    expect(frame.moving).toBe(false);
    expect(thumbShapes(size, frame, false, "slider")[0]).toMatchObject({
      role: "slider",
      rect: { width: 37 * 1.55, height: 24 * 1.55 },
      alpha: 1,
      magnify: 1,
    });
    slider.release();
    for (let i = 0; i < hz / 10; i++) frame = slider.advance(80);
    expect(frame.progress).toBeGreaterThan(0.4);
    expect(frame.progress).toBeLessThan(0.6);
    for (let i = 0; i < hz; i++) frame = slider.advance(80);
    expect(frame).toEqual({ ...rest, position: 80 });
  });

  test(`slider flexes with acceleration and relaxes at constant speed at ${hz} Hz`, () => {
    const slider = sliderAt(hz);
    slider.advance(0);
    slider.press();
    let frame = slider.advance(0);
    for (let i = 1; i <= hz / 2; i++) frame = slider.advance((600 * i) / hz);
    // Sum the analytic critical step responses to the equal input increments.
    let expected = 0;
    for (let i = 1; i <= hz / 2; i++) {
      const t = (2 * Math.PI * i) / hz / 0.4;
      expected += (600 / hz) * (1 - (1 + t) * Math.exp(-t));
    }
    expect(frame.position).toBeCloseTo(expected, 6);
    expect(Math.abs(frame.stretch)).toBeLessThan(0.05);
    const rect = thumbLensRect(size, frame, false, "slider");
    expect(rect.x + rect.width / 2).toBeCloseTo(size.width / 2 + frame.lensOffset);
    const reversed = slider.advance(280);
    expect(reversed.position).toBeGreaterThan(frame.position);
    for (let i = 0; i < hz * 3; i++) frame = slider.advance(10);
    expect(frame.position).toBe(10);
    expect(frame.lensOffset).toBe(0);
    expect(frame.stretch).toBeCloseTo(0);
    expect(frame.moving).toBe(false);
  });

  test(`glass trails, swings ahead and rebounds around the fill at ${hz} Hz`, () => {
    const slider = sliderAt(hz);
    const rtl = sliderAt(hz);
    slider.advance(0);
    rtl.advance(0);
    slider.press();
    rtl.press(true);
    const offsets: number[] = [];
    for (let i = 1; i <= hz; i++) {
      const target = Math.min(300, (600 * i) / hz);
      const frame = slider.advance(target);
      const mirror = rtl.advance(target);
      const rect = thumbLensRect(size, frame, false, "slider");
      const offset = rect.x + rect.width / 2 - size.width / 2;
      expect(offset).toBeCloseTo(-mirror.lensOffset);
      expect(frame.position).toBeLessThanOrEqual(target);
      offsets.push(offset);
    }
    expect(Math.min(...offsets.slice(0, hz / 4))).toBeLessThan(-2);
    expect(Math.max(...offsets.slice(hz / 2))).toBeGreaterThan(2);
    expect(Math.min(...offsets.slice(hz / 2))).toBeLessThan(-0.2);
    // The opposite impulse compresses the glass after braking.
    expect(slider.advance(300).stretch).toBeLessThan(0);
    for (let i = 0; i < hz; i++) slider.advance(300);
    expect(slider.advance(300).stretch).toBeCloseTo(0);
  });

  test(`a quick drag has weight and a delayed squeeze at ${hz} Hz`, () => {
    const slider = sliderAt(hz);
    slider.advance(0);
    slider.press();
    for (let i = 0; i < hz / 2; i++) slider.advance(0);
    // Drag 160 px in 200 ms, then hold the pointer still.
    let frame = slider.advance(0);
    for (let i = 1; i <= hz / 5; i++) frame = slider.advance((800 * i) / hz);
    expect(frame.position).toBeGreaterThan(71);
    expect(frame.position).toBeLessThan(76);
    expect(frame.stretch).toBeGreaterThan(0.06);
    for (let i = 0; i < hz / 4; i++) frame = slider.advance(160);
    expect(frame.position).toBeGreaterThan(154);
    expect(frame.stretch).toBeLessThan(-0.02);
    for (let i = 0; i < 3 * hz; i++) frame = slider.advance(160);
    expect(frame).toMatchObject({ position: 160, stretch: 0, lensOffset: 0, moving: false });
  });
}

test("the ends resist a pull and spring back even if the lift is interrupted", () => {
  const slider = sliderAt(60);
  const rest = slider.advance(0);
  slider.press();
  let frame = slider.advance(0, -200);
  for (let i = 0; i < 30; i++) frame = slider.advance(0, -200);
  expect(frame.pull).toBeLessThan(-10);
  expect(frame.pull).toBeGreaterThan(-12);
  expect(Math.abs(frame.stretch)).toBeLessThan(0.02);
  expect(frame.position).toBe(0);
  slider.release();
  for (let i = 0; i < 6; i++) frame = slider.advance(0);
  slider.press();
  const grabbed = slider.advance(0);
  expect(Math.abs(grabbed.progress - frame.progress)).toBeLessThan(0.32);
  slider.release();
  for (let i = 0; i < 120; i++) frame = slider.advance(0);
  expect(frame).toEqual(rest);
});

test("reduced motion gives immediate feedback without lag, stretch or overscroll", () => {
  const slider = createSliderMachine({ reducedMotion: () => true });
  slider.advance(0, 0, 0);
  slider.press(0, false, false, 2);
  expect(slider.advance(0, 0, 240, 100)).toEqual({
    position: 240,
    lensOffset: 0,
    progress: 1,
    stretch: 0,
    pull: 0,
    moving: false,
  });
  slider.release(10);
  expect(slider.advance(0, 10, 240).progress).toBe(0);
});
