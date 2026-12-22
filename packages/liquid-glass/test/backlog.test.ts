import { expect, test } from "vite-plus/test";
import { Backlog } from "../src/render/backlog";
import { recordingGl } from "./gl-stub";

function setup() {
  const done = new Set<unknown>();
  let lost = false;
  const recording = recordingGl({
    getSyncParameter: (sync: never) => (done.has(sync) ? recording.gl.SIGNALED : 0),
    isContextLost: () => lost,
  });
  const syncs: unknown[] = [];
  const gl = recording.gl;
  const make = gl.fenceSync.bind(gl);
  const backlog = new Backlog(
    new Proxy(gl, {
      get(target, name) {
        if (name !== "fenceSync") return Reflect.get(target, name);
        return (...args: Parameters<typeof make>) => {
          const sync = make(...args);
          syncs.push(sync);
          return sync;
        };
      },
    }),
  );
  return {
    backlog,
    recording,
    finish: (index: number) => done.add(syncs[index]),
    lose: () => {
      lost = true;
    },
  };
}

test("frames count until the GPU has finished them, in order", () => {
  const { backlog, recording, finish } = setup();
  expect(backlog.count(0)).toBe(0);
  backlog.add(0);
  backlog.add(8);
  expect(backlog.count(10)).toBe(2);
  finish(0);
  expect(backlog.count(11)).toBe(1);
  finish(1);
  expect(backlog.count(12)).toBe(0);
  expect(recording.named("deleteSync")).toHaveLength(2);
  // Nothing is asked of the GPU while no frame is out.
  recording.calls.length = 0;
  expect(backlog.count(13)).toBe(0);
  expect(recording.calls).toHaveLength(0);
});

test("a frame that never finishes holds the next back only so long", () => {
  const { backlog } = setup();
  backlog.add(0);
  expect(backlog.count(150)).toBe(1);
  expect(backlog.count(1000)).toBe(0);
});

test("a lost context has nothing to finish", () => {
  const { backlog, lose } = setup();
  backlog.add(0);
  lose();
  expect(backlog.count(1)).toBe(0);
});

test("the next frame may start just before the last is expected to finish", () => {
  const { backlog, finish } = setup();
  backlog.add(0);
  // Nothing is known yet: one frame may queue behind another, a third may not.
  expect(backlog.ready(5)).toBe(true);
  backlog.add(5);
  expect(backlog.ready(6)).toBe(false);
  finish(0);
  // The first took 25 ms; the second started when it ended, at 25.
  expect(backlog.ready(25)).toBe(false);
  expect(backlog.ready(45)).toBe(false);
  expect(backlog.ready(46)).toBe(true);
  finish(1);
  expect(backlog.ready(50)).toBe(true);
});
