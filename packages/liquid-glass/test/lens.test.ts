import { expect, test } from "vite-plus/test";
import { createLensMachine, lensShapes } from "../src/motion/lens";
import type { LensFrame, LensLayout } from "../src/motion/lens";
import type { Rect } from "../src/protocol";

const segment = (i: number): Rect => ({ x: 2 + 98 * i, y: 2, width: 96, height: 28 });
const layout = (disabled: boolean[] = []): LensLayout => ({
  bar: { x: 0, y: 0, width: 296, height: 32 },
  segments: [segment(0), segment(1), segment(2)],
  disabled,
  dpr: 2,
});
const centreOf = (r: Rect) => r.x + r.width / 2;
const middle = { y: 16 };
const hz = 120;

function setup(options: { disabled?: boolean[]; profile?: "segmented" | "tabBar" } = {}) {
  const machine = createLensMachine(layout(options.disabled), 0, {
    profile: options.profile ?? "segmented",
  });
  let now = 0;
  let frame: LensFrame = machine.advance(0, now);
  const run = (seconds: number) => {
    const count = Math.max(1, Math.round(seconds * hz));
    for (let i = 0; i < count; i++) frame = machine.advance(1 / hz, (now += 1000 / hz));
    return frame;
  };
  const pills = () =>
    lensShapes(frame, { bar: "capsule", segment: null, restBar: layout().bar }).filter(
      (shape) => shape.role === "pill",
    );
  return {
    machine,
    run,
    pills,
    press: (index: number, x = centreOf(segment(index))) =>
      machine.press(index, { x, ...middle }, now),
    move: (x: number) => machine.move({ x, ...middle }),
    release: (commit = true) => machine.release(commit, now),
  };
}

test("a hovered segment shows a faint pill under the selection that sleeps once shown", () => {
  const { machine, run, pills } = setup();
  machine.hover(1);
  const shown = run(0.6);
  expect(shown.hoverAlpha).toBeCloseTo(1, 3);
  expect(centreOf(shown.hoverPill!)).toBeCloseTo(centreOf(segment(1)), 3);
  expect(shown.moving).toBe(false);
  const [hover, selected] = pills();
  expect(hover?.rect).toEqual(shown.hoverPill);
  expect(hover?.alpha).toBeGreaterThan(0.3);
  expect(hover?.alpha).toBeLessThan(selected.alpha * 0.6);
  expect(centreOf(selected.rect)).toBeCloseTo(centreOf(segment(0)), 3);
});

test("the hover pill slides between unselected segments instead of blinking", () => {
  const { machine, run } = setup();
  machine.hover(1);
  run(0.6);
  machine.hover(2);
  const sliding = run(0.06);
  expect(sliding.hoverAlpha).toBeGreaterThan(0.95);
  expect(centreOf(sliding.hoverPill!)).toBeGreaterThan(centreOf(segment(1)) + 5);
  expect(centreOf(sliding.hoverPill!)).toBeLessThan(centreOf(segment(2)) - 5);
  const settled = run(0.6);
  expect(centreOf(settled.hoverPill!)).toBeCloseTo(centreOf(segment(2)), 3);
  expect(settled.moving).toBe(false);
});

test("no hover pill on the selected or a disabled segment, under a press, or after leaving", () => {
  const { machine, run, pills, press, release } = setup({ disabled: [false, false, true] });
  machine.hover(0);
  expect(run(0.6)).toMatchObject({ hoverPill: null, hoverAlpha: 0 });
  machine.hover(2);
  expect(run(0.6)).toMatchObject({ hoverPill: null, hoverAlpha: 0 });

  machine.hover(1);
  expect(run(0.6).hoverAlpha).toBeCloseTo(1, 3);
  press(1);
  expect(run(0.4).hoverPill).toBeNull();
  release();
  // The hovered segment is now the selection: still no hover pill.
  const settled = run(1.5);
  expect(settled).toMatchObject({ selected: 1, hoverPill: null, moving: false });
  expect(pills()).toHaveLength(1);

  machine.hover(0);
  expect(run(0.6).hoverAlpha).toBeCloseTo(1, 3);
  machine.hover(null);
  expect(run(0.6)).toMatchObject({ hoverPill: null, hoverAlpha: 0, moving: false });
});

test("a quick tap on another segment glides there as a lifted lens, then settles into the pill", () => {
  const { run, press, release } = setup();
  press(2);
  expect(run(1 / 30)).toMatchObject({ lift: 0, pill: segment(0) });
  expect(release()).toBe(2);
  // Still lifted near the end of the hold, partway across.
  const gliding = run(0.14);
  const t = ((Math.round(0.14 * hz) / hz) * 2 * Math.PI) / 0.25;
  expect(gliding.lift).toBeCloseTo(1 - (1 + t) * Math.exp(-t), 8);
  expect(gliding.lensAlpha).toBe(1);
  expect(gliding.pillAlpha).toBeCloseTo(1 - gliding.lift);
  expect(centreOf(gliding.lens)).toBeGreaterThan(centreOf(segment(0)) + 20);
  expect(centreOf(gliding.lens)).toBeLessThan(centreOf(segment(2)) + 2);
  // The hold ends and the lift falls.
  expect(run(0.15).lift).toBeLessThan(0.9);
  const settled = run(1.5);
  expect(settled).toMatchObject({ selected: 2, lensAlpha: 0, pillAlpha: 1, moving: false });
  expect(settled.pill).toEqual(segment(2));
});

test("a tap on the selected segment lifts and falls without being held", () => {
  const { run, press, release } = setup();
  press(0);
  run(1 / 30);
  expect(release()).toBe(0);
  // At the same moment the tap on another segment is still held at its peak.
  expect(run(0.14).lift).toBeLessThan(0.97);
  expect(run(1.5)).toMatchObject({ selected: 0, pillAlpha: 1, lensAlpha: 0, moving: false });
});

test("the lens fades in and the pill out smoothly as the lift rises", () => {
  const { run, press } = setup();
  let previous = run(1 / hz);
  expect(previous).toMatchObject({ lensAlpha: 0, pillAlpha: 1 });
  press(0);
  let jumps = 0;
  for (let i = 0; i < 30; i++) {
    const frame = run(1 / hz);
    if (Math.abs(frame.lensAlpha - previous.lensAlpha) > 0.5) jumps += 1;
    if (Math.abs(frame.pillAlpha - previous.pillAlpha) > 0.5) jumps += 1;
    previous = frame;
  }
  expect(jumps).toBe(0);
  expect(previous.lensAlpha).toBe(1);
  expect(previous.pillAlpha).toBeCloseTo((1 + 2 * Math.PI) * Math.exp(-2 * Math.PI), 6);
});

test("a fast drag stretches the lens along its path, it wobbles when stopped and settles clean", () => {
  const { run, press, move, release } = setup();
  press(0);
  const held = run(0.5);
  const rest = { width: held.lens.width, height: held.lens.height };
  let x = centreOf(segment(0));
  let widest = 0;
  let thinnest = Infinity;
  // 600 px/s toward the last segment.
  for (let i = 0; i < 0.3 * hz; i++) {
    x += 600 / hz;
    move(x);
    const frame = run(1 / hz);
    widest = Math.max(widest, frame.lens.width);
    thinnest = Math.min(thinnest, frame.lens.height);
  }
  expect(widest).toBeGreaterThan(rest.width * 1.04);
  expect(thinnest).toBeLessThan(rest.height * 0.95);
  // The finger stops: the lens springs back past its rest shape.
  let narrowest = Infinity;
  for (let i = 0; i < 0.4 * hz; i++) narrowest = Math.min(narrowest, run(1 / hz).lens.width);
  expect(narrowest).toBeLessThan(rest.width);
  expect(release()).toBe(2);
  const settled = run(2);
  expect(settled).toMatchObject({ selected: 2, lensAlpha: 0, pillAlpha: 1, moving: false });
  expect(settled.pill).toEqual(segment(2));
});

const tabs: LensLayout = {
  bar: { x: 0, y: 0, width: 258, height: 58 },
  segments: [5, 85, 165].map((x) => ({ x, y: 4, width: 88, height: 50 })),
  dpr: 2,
};

for (const count of [3, 4]) {
  test(`all ${count} held tabs stay on the icon grid, including at the ends`, () => {
    const bar = { ...tabs.bar, width: 80 * count + 18 };
    const pitch = (bar.width - 16) / count;
    const segments = Array.from({ length: count }, (_, i) => ({
      x: 4 + pitch * i,
      y: 4,
      width: pitch + 8,
      height: 50,
    }));
    const radii = { bar: "capsule", segment: null, restBar: bar, tabBar: true } as const;
    for (const [index, slot] of segments.entries()) {
      const machine = createLensMachine({ bar, segments, dpr: 5 }, 1, { profile: "tabBar" });
      machine.press(1, { x: centreOf(segments[1]), y: 29 }, 0);
      machine.move({ x: centreOf(slot), y: 29 });
      for (let i = 1; i <= 3 * hz; i++) machine.advance(1 / hz, (1000 * i) / hz);
      const held = machine.advance(0, 3000);
      const shapes = lensShapes(held, radii);
      expect(shapes.find((s) => s.role === "body")?.light).toBe(0);
      const lens = shapes.find((s) => s.role === "lens")!;
      expect(lens.selectionLens).toBe("tab");
      const left = held.bar.x - lens.rect.x;
      const right = lens.rect.x + lens.rect.width - (held.bar.x + held.bar.width);
      // The captured icons scale with the pressed bar across all columns.
      const icon = held.bar.x + (centreOf(slot) / bar.width) * held.bar.width;
      expect(centreOf(lens.rect)).toBeCloseTo(icon);
      if (index === 0 || index === count - 1) {
        const side = index === 0 ? left : right;
        const top = held.bar.y - lens.rect.y;
        expect(side).toBeGreaterThan(3.5);
        expect(Math.abs(side - top)).toBeLessThan(0.5);
      }
      machine.release(true, 3000);
      for (let i = 1; i <= 2 * hz; i++) machine.advance(1 / hz, 3000 + (1000 * i) / hz);
      const rest = lensShapes(machine.advance(0, 5000), radii);
      expect(rest.find((s) => s.role === "pill")?.rect.x).toBeCloseTo(slot.x);
    }
  });
}

test("the segmented lens clears both edges without moving the bar or resizing its resting pill", () => {
  const { press, run, release } = setup();
  press(0);
  const held = run(0.6);
  expect(held.bar).toEqual(layout().bar);
  expect(held.lens.width).toBeCloseTo(120);
  expect(held.lens.height).toBeCloseTo(44);
  expect(held.magnify).toBeCloseTo(1.19);
  const radii = { bar: "capsule", segment: null, restBar: layout().bar } as const;
  const lens = lensShapes(held, radii).find((s) => s.role === "lens");
  expect(lens).toMatchObject({ selectionLens: "segment", rect: held.lens });
  release();
  const rest = run(1);
  expect(rest.pill).toEqual(segment(0));
  expect(lensShapes(rest, radii).some((s) => s.role === "lens")).toBe(false);
});

test("a held tab grows by 16 points before the platter transform", () => {
  for (const extra of [0, 60]) {
    const wide = {
      ...tabs,
      bar: { ...tabs.bar, width: tabs.bar.width + 3 * extra },
      segments: tabs.segments.map((r, i) => ({ ...r, x: r.x + i * extra, width: r.width + extra })),
    };
    const machine = createLensMachine(wide, 1, { profile: "tabBar" });
    machine.hover(2);
    expect(machine.advance(1 / 60, 0).hoverPill).toBeNull();
    machine.press(1, { x: wide.bar.width / 2, y: 29 }, 0);
    for (let i = 1; i < hz; i++) machine.advance(1 / hz, (1000 * i) / hz);
    const held = machine.advance(1 / hz, 1000);
    const scale = 1 + (16 - (12 * (58 - 44)) / 116) / wide.bar.width;
    expect(held.lens.width).toBeCloseTo((104 + extra) * scale);
    expect(held.lens.height).toBeCloseTo(66 * scale);
    expect(held.bar.width / wide.bar.width).toBeCloseTo(scale, 3);
    expect(held).toMatchObject({ lensAlpha: 1, pillAlpha: 0, magnify: 1.16, moving: false });
    expect(centreOf(held.lens)).toBeCloseTo(wide.bar.width / 2);
  }
});

// On the slower switches the lens is still travelling at peak width.
// It reaches the destination as the glass fades, then the pill rebounds.
for (const rate of [60, 120, 165]) {
  for (const distance of [1, 2]) {
    test(`a ${distance}-tab tap carries momentum into the resting pill at ${rate} Hz`, () => {
      const machine = createLensMachine(tabs, 0, { profile: "tabBar" });
      const target = 49 + 80 * distance;
      machine.press(distance, { x: target, y: 29 }, 0);
      let frame = machine.advance(0, 0);
      let tick = 0;
      const at = (ms: number) => {
        while (tick < Math.round((ms * rate) / 1000))
          frame = machine.advance(1 / rate, (++tick * 1000) / rate);
        return frame;
      };
      const progress = (lens: Rect) => (centreOf(lens) - 49) / (target - 49);
      const rising = at(100);
      expect(progress(rising.lens)).toBeGreaterThan(0.4);
      expect(progress(rising.lens)).toBeLessThan(0.52);
      const t = (2 * Math.PI * Math.round(rate / 10)) / rate / 0.25;
      expect(rising.lift).toBeCloseTo(1 - (1 + t) * Math.exp(-t), 7);
      machine.release(true, 100);
      const wide = at(200);
      expect(progress(wide.lens)).toBeCloseTo(0.86, 1);
      expect(wide.lens.width).toBeGreaterThan(110);
      expect(wide.lens.height).toBeLessThan(61);
      expect(Math.abs(centreOf(at(300).lens) - target)).toBeLessThan(6);
      const landing = at(433);
      expect(landing.lensAlpha).toBeCloseTo(4 * landing.lift);
      expect(landing.moving).toBe(true);
      expect(centreOf(landing.pill) - target).toBeGreaterThan(2 * distance);
      expect(landing.pill.width).toBeLessThan(88);
      expect(centreOf(at(600).pill)).toBeLessThan(centreOf(landing.pill));
      expect(at(1500)).toMatchObject({ pill: tabs.segments[distance], moving: false });
    });
  }
}

test("a second press can reverse the landing without resetting the contour", () => {
  const machine = createLensMachine(tabs, 0, { profile: "tabBar" });
  machine.press(2, { x: 209, y: 29 }, 0);
  let frame = machine.advance(0, 0);
  for (let i = 1; i <= 24; i++) {
    frame = machine.advance(1 / 60, (1000 * i) / 60);
    if (i === 6) machine.release(true, 100);
  }
  machine.press(0, { x: 49, y: 29 }, 400);
  expect(machine.advance(0, 400).pill).toEqual(frame.pill);
  for (let i = 25; i <= 90; i++) {
    frame = machine.advance(1 / 60, (1000 * i) / 60);
    if (i === 30) machine.release(true, 500);
    if (i === 48) expect(centreOf(frame.pill)).toBeLessThan(45);
  }
  expect(frame).toMatchObject({ pill: tabs.segments[0], moving: false });
});

test("travel and deformation reverse and settle at both 60 and 120 Hz", () => {
  const sample = (rate: number) => {
    const machine = createLensMachine(tabs, 0, { profile: "tabBar" });
    machine.press(0, { x: 49, y: 29 }, 0);
    let frame = machine.advance(0, 0);
    const frames = [];
    for (let i = 0; i < rate * 1.5; i++) {
      if (i === rate / 4) machine.move({ x: 209, y: 29 });
      if (i === rate / 3) machine.move({ x: 49, y: 29 });
      if (i === rate / 2) machine.release(false, 500);
      frame = machine.advance(1 / rate, (1000 * (i + 1)) / rate);
      if ((i + 1) % (rate / 60) === 0) frames.push(frame.lens);
    }
    expect(frame.pill).toEqual(tabs.segments[0]);
    expect(frame.lensAlpha).toBe(0);
    return frames;
  };
  for (const rate of [60, 120]) {
    const trace = sample(rate);
    expect(Math.max(...trace.map((r) => r.width))).toBeGreaterThan(116);
    expect(Math.min(...trace.map((r) => r.height))).toBeGreaterThan(35);
    expect(centreOf(trace[19])).toBeGreaterThan(centreOf(trace[14]));
    expect(centreOf(trace[29])).toBeLessThan(centreOf(trace[19]));
    expect(trace.at(-1)).toEqual(tabs.segments[0]);
  }
});

for (const profile of ["segmented", "tabBar"] as const) {
  test(profile + " follows a reversed layout and cancels without changing selection", () => {
    const rtl = {
      ...tabs,
      segments: tabs.segments.map((r) => ({ ...r, x: tabs.bar.width - r.x - r.width })),
    };
    const machine = createLensMachine(rtl, 0, { profile });
    machine.press(0, { x: 199, y: 29 }, 0);
    machine.move({ x: 39, y: 29 });
    let frame = machine.advance(0, 0);
    for (let i = 1; i <= 30; i++) frame = machine.advance(1 / 60, (i * 1000) / 60);
    expect(centreOf(frame.lens)).toBeLessThan(51);
    expect(frame.selected).toBe(0);
    expect(machine.release(false, 500)).toBe(0);
    for (let i = 31; i <= 120; i++) frame = machine.advance(1 / 60, (i * 1000) / 60);
    expect(frame.pill).toEqual(rtl.segments[0]);
    expect(frame.moving).toBe(false);
  });

  test(profile + " respects reduced motion for press, drag, and release", () => {
    const machine = createLensMachine(tabs, 0, { profile, reducedMotion: () => true });
    machine.press(1, { x: 129, y: 29 }, 0);
    expect(machine.advance(1 / 60, 17)).toMatchObject({
      bar: tabs.bar,
      pill: tabs.segments[1],
      lift: 0,
      moving: false,
    });
    machine.move({ x: centreOf(tabs.segments[2]), y: 29 });
    expect(machine.release(true, 34)).toBe(2);
    expect(machine.advance(1 / 60, 50)).toMatchObject({
      bar: tabs.bar,
      pill: tabs.segments[2],
      lensAlpha: 0,
      moving: false,
    });
  });
}

test("a tab drag retains the last highlighted item when the pointer leaves the row", () => {
  const { press, move, release } = setup({ profile: "tabBar" });
  press(0);
  move(150);
  move(450);
  expect(release()).toBe(1);
});

test("only a grab of the selected segment continues beyond the 70px margin", () => {
  const { machine, press, release } = setup();
  press(1);
  machine.move({ x: 150, y: 102 });
  expect(release()).toBe(0);
  press(1);
  machine.move({ x: 150, y: 101 });
  expect(release()).toBe(1);
  press(1);
  machine.move({ x: 250, y: 200 });
  expect(release()).toBe(2);
});
