import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import type { PageMessage, Picture, WorkerMessage } from "../src/protocol";
import { createTelemetry } from "../src/scene/telemetry";

/** iOS: the page keeps its canvases, and puts on them what the worker sends. */

const { workers } = vi.hoisted(() => ({
  workers: [] as { sent: unknown[]; say(message: unknown): void }[],
}));
vi.mock("../src/render/worker.ts?worker&inline", () => ({
  default: class extends EventTarget {
    sent: unknown[] = [];
    constructor() {
      super();
      workers.push(this);
    }
    postMessage(message: unknown) {
      this.sent.push(message);
    }
    say(data: unknown) {
      this.dispatchEvent(new MessageEvent("message", { data }));
    }
    terminate() {}
  },
}));

beforeEach(() => {
  workers.length = 0;
  vi.stubGlobal("Worker", class {});
  vi.stubGlobal("OffscreenCanvas", class {});
  vi.stubGlobal(
    "HTMLCanvasElement",
    class {
      transferControlToOffscreen() {}
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function setup() {
  vi.useFakeTimers();
  // A disposed client leaves its worker to the next one: start without.
  vi.resetModules();
  const { createRenderClient } = await import("../src/render/client");
  const log: string[] = [];
  const client = createRenderClient({
    pictures: true,
    telemetry: createTelemetry({ enabled: false }),
    onError: (message) => log.push(message),
    onReady() {},
    onLost() {},
  });
  const worker = workers.at(-1)!;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const sent = worker.sent as PageMessage[];
  const start = sent[0]!;
  const epoch = start.type === "start" ? start.epoch : undefined;
  const say = (message: WorkerMessage) => worker.say(message);
  say({ type: "ready", epoch });
  const canvas = (name: string) => {
    let width = 1;
    let height = 1;
    const context = {
      globalCompositeOperation: "source-over",
      clearRect: (...at: number[]) => log.push(`${name} clear ${at.join()}`),
      drawImage: (_: unknown, ...at: number[]) =>
        log.push(`${name} ${context.globalCompositeOperation} ${at.join()}`),
    };
    const resized = () => log.push(`${name} resized`);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return {
      get width() {
        return width;
      },
      set width(value) {
        width = value;
        resized();
      },
      get height() {
        return height;
      },
      set height(value) {
        height = value;
        resized();
      },
      getContext: () => context,
    } as unknown as HTMLCanvasElement;
  };
  const bitmap = (name: string) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    ({ close: () => log.push(`${name} closed`) }) as unknown as ImageBitmap;
  const present = (sequence: number, pictures: Picture[], from = epoch) =>
    say({ type: "presented", sequence, at: 0, pictures, epoch: from });
  return { client, sent, log, canvas, bitmap, present, epoch };
}

const at = { x: 8, y: 16, width: 30, height: 20, dx: 0, dy: 0, canvasWidth: 30, canvasHeight: 20 };

test("each part of a picture lands on the canvas it is for", async () => {
  const { client, sent, log, canvas, bitmap, present } = await setup();
  client.attach(1, canvas("glass"));
  client.attach(1, canvas("shadow"), true);
  client.attach(2, canvas("other"));
  // The worker is told of them, and given none.
  expect(sent.filter((message) => message.type === "attach")).toEqual([
    { type: "attach", surface: 1, canvas: null, cast: false },
    { type: "attach", surface: 1, canvas: null, cast: true },
    { type: "attach", surface: 2, canvas: null, cast: false },
  ]);
  const whole = [
    { ...at, surface: 1, cast: false },
    { ...at, surface: 1, cast: true, x: 50, width: 5, height: 4, canvasWidth: 5, canvasHeight: 4 },
  ];
  present(1, [{ bitmap: bitmap("first"), parts: whole }]);
  expect(log.filter((line) => !line.endsWith("resized"))).toEqual([
    "glass copy 8,16,30,20,0,0,30,20",
    "shadow copy 50,16,5,4,0,0,5,4",
    "first closed",
  ]);
  // A part of a canvas leaves the rest of it as it was: no resize, which would clear it.
  log.length = 0;
  const part = { ...at, surface: 1, cast: false, width: 6, height: 7, dx: 3, dy: 2 };
  present(2, [{ bitmap: bitmap("second"), parts: [part] }]);
  expect(log).toEqual([
    "glass clear 3,2,6,7",
    "glass source-over 8,16,6,7,3,2,6,7",
    "second closed",
  ]);
  client.dispose();
});

test("the pictures are up when the scene hears that the frame is presented", async () => {
  const { client, log, canvas, bitmap, present } = await setup();
  client.attach(1, canvas("glass"));
  client.onPresented((sequence) => log.push(`presented ${sequence}`));
  present(7, [{ bitmap: bitmap("it"), parts: [{ ...at, surface: 1, cast: false }] }]);
  expect(log.slice(-2)).toEqual(["it closed", "presented 7"]);
  client.dispose();
});

test("a picture for glass that is gone, or for another scene, is freed and not shown", async () => {
  const { client, log, canvas, bitmap, present, epoch } = await setup();
  client.attach(1, canvas("glass"));
  const parts = [{ ...at, surface: 1, cast: false }];
  present(1, [{ bitmap: bitmap("old scene's"), parts }], epoch! + 100);
  client.detach(1);
  present(2, [{ bitmap: bitmap("late"), parts }]);
  expect(log).toEqual(["old scene's closed", "late closed"]);
  client.dispose();
});
