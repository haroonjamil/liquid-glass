import { expect, test } from "vite-plus/test";
import { createSwitchMachine } from "../src/motion/switch";
import { thumbLensRect, thumbShapes } from "../src/motion/thumb";

const size = { width: 37, height: 24 };

function setup(hz: number, rtl = false) {
  const control = createSwitchMachine(false);
  control.layout({ width: 63, travel: 22, rtl });
  let now = 0;
  const step = () => control.advance(1 / hz, (now += 1000 / hz));
  const run = (seconds: number) => {
    const count = Math.round(seconds * hz);
    for (let i = 1; i < count; i++) step();
    return step();
  };
  control.advance(0, 0);
  return {
    control,
    run,
    press: (x = rtl ? 45 : 18) => control.press(x, now),
    release: (commit = true) => control.release(commit, now),
  };
}

for (const hz of [60, 120]) {
  test(`a short switch tap crosses under a full lens at ${hz} Hz`, () => {
    const { control, run, press, release } = setup(hz);
    press();
    run(1 / 30);
    expect(release()).toBe(true);
    control.setChecked(true);
    const crossing = run(1 / 12);
    expect(crossing.progress).toBeGreaterThan(0.95);
    expect(crossing.position).toBeGreaterThan(0.35);
    expect(crossing.position).toBeLessThan(0.9);
    const lens = thumbLensRect(size, crossing);
    expect(lens.width).toBeGreaterThan(58);
    expect(crossing.well).toBeLessThan(crossing.position);
    expect(run(0.2).progress).toBeCloseTo(0.55, 1);
    const resting = run(1.6);
    expect(resting).toMatchObject({ on: true, offset: 22, moving: false });
    expect(thumbShapes(size, resting)).toEqual([]);
  });

  test(`a switch follows the grab between stops and resists pulling past them at ${hz} Hz`, () => {
    const { control, run, press, release } = setup(hz);
    press();
    const held = run(1);
    expect(held.moving).toBe(false);
    expect(thumbLensRect(size, held).width).toBe(58);
    expect(thumbLensRect(size, held).height).toBeCloseTo(115 / 3);
    control.drag(25);
    expect(run(3)).toMatchObject({ on: false, offset: 7, moving: false });
    control.drag(43);
    expect(run(1).on).toBe(false);
    control.drag(44);
    expect(run(1).on).toBe(true);
    control.drag(110);
    const pulled = run(0.5);
    expect(pulled.offset).toBeGreaterThan(22);
    expect(pulled.offset).toBeLessThan(34);
    control.drag(-50);
    expect(run(0.5).offset).toBeLessThan(0);
    expect(release()).toBe(false);
    expect(run(1)).toMatchObject({ offset: 0, progress: 0, moving: false });
  });
}

test("a mirrored drag previews on and cancellation restores the checked state", () => {
  const { control, run, press, release } = setup(60, true);
  press();
  control.drag(19);
  const preview = run(0.45);
  expect(preview.on).toBe(true);
  expect(preview.offset).toBeCloseTo(-23.86, 1);
  expect(release(false)).toBeNull();
  expect(release()).toBeNull();
  expect(run(1)).toMatchObject({ on: false, position: 0, moving: false });
});

test("reduced motion follows the finger without overscroll, delay or a tap pulse", () => {
  const control = createSwitchMachine(false, { reducedMotion: () => true });
  control.layout({ width: 63, travel: 22, rtl: false });
  control.press(18, 0);
  control.drag(80);
  expect(control.advance(0, 0)).toMatchObject({
    offset: 22,
    progress: 1,
    stretch: 0,
    moving: false,
  });
  control.release(false, 10);
  expect(control.advance(0, 10)).toMatchObject({ offset: 0, progress: 0, moving: false });
});
