import { afterEach, expect, test } from "vite-plus/test";
import { createPacer } from "../src/scene/pacer";
import { createTelemetry } from "../src/scene/telemetry";

const saved = {
  window: globalThis.window,
  document: globalThis.document,
  requestAnimationFrame: globalThis.requestAnimationFrame,
  cancelAnimationFrame: globalThis.cancelAnimationFrame,
};

afterEach(() => Object.assign(globalThis, saved));

/** A display that runs at 60 Hz when told to. */
function display() {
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
      now += 1000 / 60;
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
