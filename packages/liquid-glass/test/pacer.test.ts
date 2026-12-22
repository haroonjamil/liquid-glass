import { afterEach, expect, test, vi } from "vite-plus/test";
import { createPacer, loop } from "../src/scene/pacer";
import { createTelemetry } from "../src/scene/telemetry";

const saved = {
  window: globalThis.window,
  document: globalThis.document,
  requestAnimationFrame: globalThis.requestAnimationFrame,
  cancelAnimationFrame: globalThis.cancelAnimationFrame,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  Object.assign(globalThis, saved);
});

/** The times iOS glass is drawn at, on a page updated at `times`. */
function drawnAt(times: readonly number[]): number[] {
  let queued: FrameRequestCallback[] = [];
  display();
  vi.useFakeTimers({ toFake: ["performance"] });
  globalThis.requestAnimationFrame = (callback) => queued.push(callback);
  const draws: number[] = [];
  const pacer = createPacer({
    gesture: true,
    telemetry: createTelemetry({ enabled: false }),
    sample() {},
    wants: () => ({ draw: true, awake: true }),
    inFlight: () => 0,
    draw(now) {
      draws.push(now);
      return true;
    },
    step() {},
    park() {},
  });
  pacer.wake();
  const start = performance.now();
  for (const time of times) {
    vi.advanceTimersByTime(start + time - performance.now());
    const due = queued;
    queued = [];
    for (const callback of due) callback(start + time);
  }
  pacer.destroy();
  vi.useRealTimers();
  return draws.map((at) => Math.round(at - start));
}

const updates = (gaps: readonly number[]): number[] => {
  let at = 0;
  return gaps.map((gap) => (at += gap));
};

test("iOS draws in every update of a page that runs at 60 Hz, late ones included", () => {
  // A late update comes a slot of the 120 Hz display later, and the next one makes up for it.
  const times = updates([8, 17, 17, 25, 8, 17, 17, 25, 8, 25, 8, 17]);
  expect(drawnAt(times)).toEqual(times);
});

test("iOS holds 60 Hz on a page that runs at 120 Hz", () => {
  // Its timestamps are rounded, and off by a ms now and then.
  const times = Array.from({ length: 120 }, (_, i) =>
    Math.round((i + 1) * (1000 / 120) + (i % 5 === 0 ? 1 : 0)),
  );
  // Evenly: every other update, not two in a row and then none for a while.
  expect(drawnAt(times)).toEqual(times.filter((_, i) => i % 2 === 0));
});

test("iOS does not replay the frames a long stall missed", () => {
  const every = 1000 / 120;
  const after = Array.from({ length: 24 }, (_, i) => 500 + i * every);
  const draws = drawnAt([8, 25, 42, ...after]).filter((at) => at >= 500);
  // 200 ms are 12 frames, and the one after the stall may be followed by one a slot later.
  expect(draws.length).toBeLessThanOrEqual(13);
});

/** A display that runs at `hz` (default 60 Hz) when told to. */
function display(hz = 60) {
  let queued: FrameRequestCallback[] = [];
  // The pacer keeps time from performance.now() until a frame tells it otherwise.
  let now = performance.now();
  Object.assign(globalThis, {
    window: globalThis,
    document: {
      visibilityState: "visible",
      scrollingElement: null,
      documentElement: {},
      addEventListener() {},
      removeEventListener() {},
    },
    requestAnimationFrame: (callback: FrameRequestCallback) => queued.push(callback),
    cancelAnimationFrame() {},
  });
  return (frames: number) => {
    for (let i = 0; i < frames; i++) {
      now += 1000 / hz;
      const due = queued;
      queued = [];
      for (const callback of due) callback(now);
    }
  };
}

test("motion keeps time while the worker is behind, and the owed frame draws once it catches up", () => {
  const run = display();
  let inFlight = 2;
  let owed = true;
  let drawn = 0;
  let stepped = 0;
  const pacer = createPacer({
    gesture: false,
    telemetry: createTelemetry({ enabled: false }),
    sample() {},
    wants: () => ({ draw: owed, awake: owed }),
    inFlight: () => inFlight,
    draw() {
      drawn++;
      owed = false;
      return true;
    },
    step(_now, dt) {
      stepped += dt;
    },
    park() {},
  });
  pacer.wake();

  // A worker still compiling its shaders presents nothing for half a second.
  run(30);
  expect(drawn).toBe(0);
  expect(stepped).toBeGreaterThan(0.4);

  inFlight = 0;
  run(1);
  expect(drawn).toBe(1);
  pacer.destroy();
});

test("drawNow posts immediately even within minFrameMs of the previous draw", () => {
  display();
  let drawn = 0;
  let owed = true;
  const pacer = createPacer({
    gesture: false,
    telemetry: createTelemetry({ enabled: false }),
    sample() {},
    wants: () => ({ draw: owed, awake: owed }),
    inFlight: () => 0,
    draw() {
      drawn++;
      owed = false;
      return true;
    },
    step() {},
    park() {},
  });
  pacer.drawNow();
  expect(drawn).toBe(1);

  owed = true;
  pacer.drawNow();
  expect(drawn).toBe(2);
  pacer.destroy();
});

test("high-Hz display skips sub-minFrameMs wants() polls while active", () => {
  const run = display(480);
  let samples = 0;
  let polls = 0;
  let drawn = 0;
  const pacer = createPacer({
    gesture: false,
    telemetry: createTelemetry({ enabled: false }),
    sample() {
      samples++;
    },
    wants() {
      polls++;
      return { draw: true, awake: true };
    },
    inFlight: () => 0,
    draw() {
      drawn++;
      return true;
    },
    step() {},
    park() {},
  });
  pacer.wake();

  // 30 ticks at 480 Hz (~62.5 ms): every tick samples, but wants() only runs when a frame is due.
  run(30);
  expect(samples).toBe(30);
  expect(polls).toBe(drawn);
  expect(polls).toBeLessThanOrEqual(10);
  expect(drawn).toBeGreaterThanOrEqual(8);
  pacer.destroy();
});

test("high-Hz display skips sub-minFrameMs idle wants() polls, wakes immediately on wake(), and still parks", () => {
  const run = display(480);
  let owed = false;
  let polls = 0;
  let drawn = 0;
  let parked = 0;
  const pacer = createPacer({
    gesture: false,
    telemetry: createTelemetry({ enabled: false }),
    sample() {},
    wants() {
      polls++;
      return { draw: owed, awake: owed };
    },
    inFlight: () => 0,
    draw() {
      drawn++;
      owed = false;
      return true;
    },
    step() {},
    park() {
      parked++;
    },
  });
  pacer.wake();

  // First tick polls because wake() ran; the next two ticks (< minFrameMs) skip wants().
  run(1);
  expect(polls).toBe(1);
  expect(drawn).toBe(0);

  run(2);
  expect(polls).toBe(1);

  // Calling wake() during idle forces the very next tick to poll even within minFrameMs.
  owed = true;
  pacer.wake();
  run(1);
  expect(polls).toBe(2);
  expect(drawn).toBe(1);

  // Coast past parkAfterMs at 480 Hz: idle ticks stay throttled and the loop still parks on time.
  const ticksToPark = Math.ceil(((loop.parkAfterMs + 40) / 1000) * 480);
  const pollsBeforeIdle = polls;
  run(ticksToPark);
  expect(pacer.running).toBe(false);
  expect(parked).toBe(1);
  expect(polls - pollsBeforeIdle).toBeLessThan(ticksToPark / 2);
  pacer.destroy();
});

test("30 Hz and missed frames advance by elapsed time without integrating a long pause", () => {
  for (const hz of [30, 20, 1]) {
    const run = display(hz);
    let elapsed = 0;
    const pacer = createPacer({
      gesture: false,
      telemetry: createTelemetry({ enabled: false }),
      sample() {},
      wants: () => ({ draw: true, awake: true }),
      inFlight: () => 0,
      draw(_now, dt) {
        elapsed += dt;
        return true;
      },
      step() {},
      park() {},
    });
    pacer.wake();
    run(1);
    elapsed = 0;
    run(hz);
    expect(elapsed).toBeCloseTo(hz === 1 ? 0.1 : 1, 5);
    pacer.destroy();
  }
});
