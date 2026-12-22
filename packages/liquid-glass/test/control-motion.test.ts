import { expect, test } from "vite-plus/test";
import type { Radii, Shape } from "../src/protocol";
import type { GlassSurfaceHandle } from "../src/scene/scene";
import { thumbRoom } from "../src/react/thumb-stage";
import { thumbLensRect, createThumbMachine } from "../src/motion/thumb";
import { sameShapes, shape } from "../src/motion/shape";
import { createSurfaceMotion, sameSurfaceOptions } from "../src/react/hooks";
import type { MotionStep } from "../src/react/hooks";
import { sameSceneOptions } from "../src/react/scene";

const frame = 1000 / 60;

test("a resting thumb stays still, even on a frame with no time in it", () => {
  const thumb = createThumbMachine();
  for (let i = 1; i <= 5; i += 1) {
    const now = i * frame;
    expect(thumb.advance(0, now, 40)).toEqual({ progress: 0, stretch: 0, moving: false });
    expect(thumb.advance(frame / 1000, now, 40)).toEqual({
      progress: 0,
      stretch: 0,
      moving: false,
    });
  }
});

test("a held thumb still stretches as it moves, and settles back to rest", () => {
  const thumb = createThumbMachine();
  let now = 0;
  const step = (position: number) => {
    now += frame;
    return thumb.advance(frame / 1000, now, position);
  };
  step(0);
  thumb.press(now);
  for (let i = 0; i < 20; i += 1) step(0);
  let stretched = 0;
  for (let i = 1; i <= 10; i += 1) stretched = Math.max(stretched, step(i * 20).stretch);
  expect(stretched).toBeGreaterThan(0);
  thumb.release(now);
  let last = step(200);
  for (let i = 0; i < 600 && last.moving; i += 1) last = step(200);
  expect(last).toEqual({ progress: 0, stretch: 0, moving: false });
});

/** The comparison as it was, number by number from an array. */
function sameShapesByArray(a: readonly Shape[], b: readonly Shape[], epsilon = 1e-3): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const p = a[i];
    const q = b[i];
    if (p.role !== q.role || p.tint !== q.tint || p.smoothing !== q.smoothing) return false;
    const numbers = [
      p.rect.x - q.rect.x,
      p.rect.y - q.rect.y,
      p.rect.width - q.rect.width,
      p.rect.height - q.rect.height,
      p.radii[0] - q.radii[0],
      p.radii[1] - q.radii[1],
      p.radii[2] - q.radii[2],
      p.radii[3] - q.radii[3],
      p.lift - q.lift,
      p.magnify - q.magnify,
      p.alpha - q.alpha,
      p.merge - q.merge,
      p.light - q.light,
    ];
    for (const d of numbers) if (Math.abs(d) > epsilon) return false;
  }
  return true;
}

test("sameShapes answers as the array comparison did, field by field", () => {
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const base = () =>
    shape(
      "lens",
      { x: random() * 100, y: random() * 100, width: random() * 100, height: random() * 100 },
      [random() * 20, random() * 20, random() * 20, random() * 20],
      { lift: random(), magnify: 1 + random(), alpha: random(), merge: random(), light: random() },
    );
  const nudges: ((s: Shape, d: number) => Shape)[] = [
    (s, d) => ({ ...s, rect: { ...s.rect, x: s.rect.x + d } }),
    (s, d) => ({ ...s, rect: { ...s.rect, y: s.rect.y + d } }),
    (s, d) => ({ ...s, rect: { ...s.rect, width: s.rect.width + d } }),
    (s, d) => ({ ...s, rect: { ...s.rect, height: s.rect.height + d } }),
    ...[0, 1, 2, 3].map((corner) => (s: Shape, d: number) => ({
      ...s,
      radii: s.radii.map((r, i) => (i === corner ? r + d : r)) as unknown as Radii,
    })),
    (s, d) => ({ ...s, lift: s.lift + d }),
    (s, d) => ({ ...s, magnify: s.magnify + d }),
    (s, d) => ({ ...s, alpha: s.alpha + d }),
    (s, d) => ({ ...s, merge: s.merge + d }),
    (s, d) => ({ ...s, light: s.light + d }),
  ];
  for (let i = 0; i < 200; i += 1) {
    const a = base();
    for (const nudge of nudges)
      for (const d of [0, 5e-4, -5e-4, 1e-3, 2e-3, -2e-3, 1, Number.NaN]) {
        const b = nudge(a, d);
        expect(sameShapes([a], [b])).toBe(sameShapesByArray([a], [b]));
        expect(sameShapes([a, a], [a, b], 1e-2)).toBe(sameShapesByArray([a, a], [a, b], 1e-2));
      }
    expect(sameShapes([a], [{ ...a, role: "thumb" }])).toBe(false);
    expect(sameShapes([a], [{ ...a, tint: [1, 0, 0, 1] }])).toBe(false);
    expect(sameShapes([a], [{ ...a, smoothing: 0.5 }])).toBe(false);
    expect(sameShapes([a], [a, a])).toBe(false);
  }
});

function fakeSurface() {
  const sent: { shapes: readonly Shape[]; layer: string | undefined }[] = [];
  const surface = {
    size: { width: 40, height: 20 },
    radii: [10, 10, 10, 10] as Radii,
    setShapes(shapes: readonly Shape[], layer?: string) {
      sent.push({ shapes, layer });
    },
  };
  return { surface, handle: surface as unknown as GlassSurfaceHandle, sent };
}

function countingStep(moving: () => boolean) {
  const calls = { count: 0 };
  const step: MotionStep = (_now, _dt, s) => {
    calls.count += 1;
    return {
      shapes: [shape("lens", { x: 0, y: 0, ...s.size }, s.radii)],
      moving: moving(),
    };
  };
  return { step, calls };
}

test("still motion sleeps: no step and no shapes until something wakes it", () => {
  const { surface, handle, sent } = fakeSurface();
  let moving = true;
  let { step, calls } = countingStep(() => moving);
  const motion = createSurfaceMotion(
    handle,
    "thumb",
    () => step,
    sameShapes,
    () => false,
  );

  expect(motion.frame(frame, 0.016)).toBe(true);
  expect(motion.frame(2 * frame, 0.016)).toBe(true);
  moving = false;
  expect(motion.frame(3 * frame, 0.016)).toBe(false);
  expect(calls.count).toBe(3);
  // Same shapes every frame: sent once.
  expect(sent.length).toBe(1);
  expect(sent[0].layer).toBe("thumb");

  for (let i = 4; i < 20; i += 1) expect(motion.frame(i * frame, 0.016)).toBe(false);
  expect(calls.count).toBe(3);
  expect(sent.length).toBe(1);

  // Input wakes it for one frame (still again, so it sleeps again).
  motion.wake();
  motion.frame(20 * frame, 0.016);
  motion.frame(21 * frame, 0.016);
  expect(calls.count).toBe(4);

  // A re-render (a new step) wakes it.
  ({ step, calls } = countingStep(() => false));
  motion.frame(22 * frame, 0.016);
  motion.frame(23 * frame, 0.016);
  expect(calls.count).toBe(1);

  // So does a new size, re-sending the shapes for it, and new corners.
  surface.size = { width: 50, height: 20 };
  motion.frame(24 * frame, 0.016);
  expect(calls.count).toBe(2);
  expect(sent.at(-1)!.shapes[0].rect.width).toBe(50);
  surface.radii = [4, 4, 4, 4];
  motion.frame(25 * frame, 0.016);
  motion.frame(26 * frame, 0.016);
  expect(calls.count).toBe(3);
});

test("layout-following motion also wakes whenever the layout may have moved", () => {
  const { handle } = fakeSurface();
  const { step, calls } = countingStep(() => false);
  let moved = false;
  const motion = createSurfaceMotion(
    handle,
    "callout",
    () => step,
    sameShapes,
    () => moved,
  );
  motion.frame(frame, 0.016);
  motion.frame(2 * frame, 0.016);
  expect(calls.count).toBe(1);
  moved = true;
  motion.frame(3 * frame, 0.016);
  motion.frame(4 * frame, 0.016);
  expect(calls.count).toBe(3);
  moved = false;
  motion.frame(5 * frame, 0.016);
  expect(calls.count).toBe(3);
});

test("motion that never sleeps steps every frame", () => {
  const { handle } = fakeSurface();
  const { step, calls } = countingStep(() => false);
  const motion = createSurfaceMotion(handle, "group", () => step, sameShapes, null);
  for (let i = 1; i <= 5; i += 1) motion.frame(i * frame, 0.016);
  expect(calls.count).toBe(5);
});

test("a surface's first update is skipped only when its options are unchanged", () => {
  const options = {
    radius: [4, 4, 8, 8] as [number, number, number, number],
    material: "clear" as const,
    tint: null,
    overhang: 6,
    lensHeight: undefined,
    body: false,
    labelsInGlass: undefined,
  };
  // A fresh radius array with the same corners is the same radius.
  expect(sameSurfaceOptions(options, { ...options, radius: [4, 4, 8, 8] })).toBe(true);
  expect(sameSurfaceOptions(options, { ...options, radius: [4, 4, 8, 9] })).toBe(false);
  expect(sameSurfaceOptions(options, { ...options, overhang: 7 })).toBe(false);
  expect(sameSurfaceOptions(options, { ...options, overhangY: 7 })).toBe(false);
  expect(sameSurfaceOptions(options, { ...options, material: "regular" })).toBe(false);
  expect(sameSurfaceOptions(options, { ...options, specular: true })).toBe(false);
  expect(sameSurfaceOptions(options, { ...options, shadowLift: 1 })).toBe(false);
});

test("a scene's first configure is skipped only when its options are unchanged", () => {
  const options = {
    material: "regular" as const,
    appearance: "auto" as const,
    tintAmount: "default" as const,
    backdrop: undefined,
    telemetry: false,
    adaptive: true,
    specular: false,
  };
  expect(sameSceneOptions(options, { ...options })).toBe(true);
  expect(sameSceneOptions(options, { ...options, appearance: "dark" })).toBe(false);
  expect(sameSceneOptions(options, { ...options, backdrop: "#000" })).toBe(false);
  expect(sameSceneOptions(options, { ...options, specular: true })).toBe(false);
});

test("thumbs need room for pull along the track alone, even on an interrupted lift", () => {
  for (const kind of ["slider", "switch"] as const) {
    for (const hz of [30, 60, 120]) {
      for (const size of [
        { width: 37, height: 24 },
        { width: 60, height: 44 },
        { width: 120, height: 65 },
      ]) {
        const { overhang, overhangY } = thumbRoom(size, kind === "slider" ? 14 : 12);
        expect(overhangY).toBeLessThan(overhang);
        const thumb = createThumbMachine({ kind });
        let past = 0;
        for (let i = 0; i < hz * 4; i++) {
          const now = (i * 1000) / hz;
          if (i % 19 === 0) thumb.press(now);
          if (i % 19 === 8) thumb.release(now);
          const raised = thumb.advance(1 / hz, now, i % 9 < 5 ? 500 : -500, size);
          const rect = thumbLensRect(size, raised, false, kind);
          past = Math.max(past, -rect.y, rect.y + rect.height - size.height);
        }
        expect(past).toBeLessThanOrEqual(overhangY);
      }
    }
  }
});
