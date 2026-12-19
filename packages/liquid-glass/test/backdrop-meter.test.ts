import { afterEach, beforeEach, expect, test } from "vite-plus/test";
import { BackdropMeter } from "../src/render/measure";
import { recordingGl } from "./gl-stub";

const VIEW = { width: 800, height: 600 };

let clock = 1000;
const realNow = performance.now.bind(performance);
beforeEach(() => {
  clock = 1000;
  Object.defineProperty(performance, "now", { value: () => clock, configurable: true });
});
afterEach(() => {
  Object.defineProperty(performance, "now", { value: realNow, configurable: true });
});

function setup() {
  // Texel x of the readback reads back as luma x / 255.
  const recording = recordingGl({
    getBufferSubData: (_target: never, _offset: never, bytes: never) => {
      const out = bytes as Uint8Array;
      for (let x = 0; x * 4 < out.length; x += 1) out[x * 4] = x;
    },
  });
  const meter = new BackdropMeter(recording.gl);
  const draws = () => {
    const out: { scissor: number[]; offset: number; boxes: number }[] = [];
    let scissor: number[] = [];
    let offset = -1;
    let boxes = 0;
    for (const call of recording.calls) {
      if (call.name === "scissor") scissor = call.args as number[];
      if (call.name === "uniform1i" && recording.uniformName(call.args[0]) === "uOffset")
        offset = call.args[1] as number;
      if (call.name === "uniform4fv" && recording.uniformName(call.args[0]) === "uBoxes")
        boxes = (call.args[3] as number) / 4;
      if (call.name === "drawArrays") out.push({ scissor, offset, boxes });
    }
    return out;
  };
  return { recording, meter, draws };
}

const box = (index: number) => [index, 10, index + 40, 50] as const;

test("surfaces over the same backdrop are measured in one draw, one texel each", () => {
  const { recording, meter, draws } = setup();
  const page = {};
  const layer = {};
  for (const id of [1, 2, 3]) meter.measure(id, page, box(id), VIEW);
  for (const id of [4, 5]) meter.measure(id, layer, box(id), VIEW);
  // Nothing is drawn until the frame's measurements are read back.
  expect(draws()).toHaveLength(0);
  meter.flush();
  expect(draws()).toEqual([
    { scissor: [0, 0, 3, 1], offset: 0, boxes: 3 },
    { scissor: [3, 0, 2, 1], offset: 3, boxes: 2 },
  ]);
  // The readback buffers were made once, not per readback.
  expect(recording.named("bufferData")).toHaveLength(3);
  const readings = meter.collect();
  expect(readings.map((reading) => [reading.id, Math.round(reading.luma * 255)])).toEqual([
    [1, 0],
    [2, 1],
    [3, 2],
    [4, 3],
    [5, 4],
  ]);
});

test("more surfaces than a readback holds are measured later, none dropped", () => {
  const { meter, draws } = setup();
  const page = {};
  for (let id = 1; id <= 70; id += 1) meter.measure(id, page, box(id), VIEW);
  meter.flush();
  expect(draws()).toEqual([{ scissor: [0, 0, 64, 1], offset: 0, boxes: 64 }]);
  expect(meter.busy).toBe(true);
  const heard = meter.collect().map((reading) => reading.id);
  expect(heard).toHaveLength(64);
  // Once the gap between readbacks has passed, the rest are measured and read.
  clock += 200;
  heard.push(...meter.collect().map((reading) => reading.id));
  expect(heard).toEqual(Array.from({ length: 70 }, (_, index) => index + 1));
  expect(meter.busy).toBe(false);
});

test("measurements asked for too soon wait for the gap, and only the latest per surface counts", () => {
  const { meter, draws } = setup();
  const page = {};
  meter.measure(1, page, box(1), VIEW);
  meter.flush();
  meter.collect();
  clock += 10;
  meter.measure(1, page, box(2), VIEW);
  meter.measure(1, page, box(3), VIEW);
  meter.flush();
  expect(draws()).toHaveLength(1);
  expect(meter.collect()).toHaveLength(0);
  clock += 200;
  expect(meter.collect().map((reading) => reading.id)).toEqual([1]);
  expect(draws()).toHaveLength(2);
});

test("nextPollMs waits out the readback gap instead of polling at 4 ms when only waiting surfaces exist", () => {
  const { meter } = setup();
  const page = {};
  expect(meter.nextPollMs(4)).toBe(-1);
  meter.measure(1, page, box(1), VIEW);
  meter.flush();
  // While a PBO fence is in flight, poll at the short cadence.
  expect(meter.nextPollMs(4)).toBe(4);
  meter.collect();
  expect(meter.nextPollMs(4)).toBe(-1);

  // Queue another measurement 10 ms later: inside the 120 ms gap, no fence is in flight.
  clock += 10;
  meter.measure(1, page, box(2), VIEW);
  meter.flush();
  expect(meter.busy).toBe(true);
  expect(meter.nextPollMs(4)).toBe(110);

  clock += 100;
  expect(meter.nextPollMs(4)).toBe(10);

  clock += 15;
  expect(meter.nextPollMs(4)).toBe(4);
  expect(meter.collect().map((reading) => reading.id)).toEqual([1]);
  expect(meter.nextPollMs(4)).toBe(-1);
});
