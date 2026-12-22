import { afterEach, expect, test, vi } from "vite-plus/test";
import { createFrameClock, createPacer, loop } from "../src/scene/pacer";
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

test("iOS draws immediately after late messages without replaying missed slots", () => {
  display();
  vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] });
  const queue: Array<() => void> = [];
  vi.stubGlobal(
    "MessageChannel",
    class {
      receive = () => {};
      port1 = {
        addEventListener: (_: string, fn: () => void) => {
          this.receive = fn;
        },
        start() {},
        close() {},
      };
      port2 = { postMessage: () => queue.push(this.receive), close() {} };
    },
  );
  const draws: number[] = [];
  const pacer = createPacer({
    gesture: true,
    boost: null,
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
  const deliver = (delay: number) => {
    vi.advanceTimersByTime(delay);
    expect(queue).toHaveLength(1);
    queue.shift()!();
  };
  deliver(0);
  deliver(9);
  deliver(9);
  deliver(53);
  // One frame per message however late it is, each at its own place on the 120 Hz grid.
  const grid = draws.map((at) => (at - loop.afterVsyncMs) / (1000 / 120));
  const due = (at: number) => Math.floor((at - loop.afterVsyncMs + loop.slackMs) / (1000 / 120));
  expect(grid.map((frame) => Math.round(frame))).toEqual([0, 9, 18, 71].map(due));
  for (const frame of grid) expect(frame).toBeCloseTo(Math.round(frame), 6);
  deliver(0);
  expect(queue).toHaveLength(0);
  expect(vi.getTimerCount()).toBe(1);
  pacer.destroy();
  expect(vi.getTimerCount()).toBe(0);
});

test("timers that fire early, late or on a rounded clock all draw the frame that is due", () => {
  const clock = createFrameClock();
  const frame = 1000 / 120;
  const vsync = 5.2;
  // rAF at 60 Hz, its timestamps rounded to 1 ms and now and then late.
  for (let i = 0; i < 40; i += 1)
    clock.see(Math.round(vsync + i * 2 * frame + (i % 7 === 0 ? 1 : 0)));
  const due = vsync + 100 * frame + loop.afterVsyncMs;
  const at = clock.frameAt(due);
  expect(Math.abs(at - due)).toBeLessThan(0.6);
  for (const late of [-0.9, 0, 1, 4, 6]) expect(clock.frameAt(due + late)).toBeCloseTo(at, 6);
  expect(clock.frameAt(due + frame)).toBeCloseTo(at + frame, 6);
  // The second sample of a frame belongs to that frame, so it reads input without drawing.
  expect(clock.frameAt(clock.sampleAfter(at + 1))).toBeCloseTo(at, 6);
  expect(clock.sampleAfter(at + 1) - at).toBeCloseTo(frame / 2, 6);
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
    boost: null,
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
    boost: null,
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
    boost: null,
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
    boost: null,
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
      boost: null,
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
