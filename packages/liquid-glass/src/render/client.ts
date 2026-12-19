import type {
  BackdropReading,
  DisplayListPatch,
  FrameUpdate,
  PageMessage,
  WorkerMessage,
} from "../protocol";
import type { Telemetry } from "../scene/telemetry";
import { isAppleTouchDevice } from "../scene/ios/detect";
import RenderWorker from "./worker.ts?worker&inline";

const supported = (): boolean =>
  typeof Worker !== "undefined" &&
  typeof OffscreenCanvas !== "undefined" &&
  typeof HTMLCanvasElement !== "undefined" &&
  "transferControlToOffscreen" in HTMLCanvasElement.prototype;

/**
 * A worker started before any scene needed it, so its GL context and shaders are ready by the
 * time the first scene arrives. It's kept with what it said before then: that it was ready, or
 * a failure to start.
 */
let warm: {
  worker: Worker;
  desynchronized: boolean;
  ready: boolean;
  failure: string | null;
  detach: () => void;
} | null = null;

/** Marks, once per page, when the first renderer was ready to draw. */
let readyMarked = false;
const markReady = () => {
  if (readyMarked) return;
  readyMarked = true;
  if (typeof performance !== "undefined" && typeof performance.mark === "function")
    performance.mark("liquid-glass:worker");
};

/**
 * Starts the render worker now: creating its WebGL2 context and compiling its shaders takes a
 * while, and needs nothing from the page. The next render client adopts it.
 */
export function warmRenderWorker(): void {
  if (warm || !supported()) return;
  // As the scene starts its client (see scene.ts).
  const desynchronized = isAppleTouchDevice();
  try {
    const worker = new RenderWorker({ name: "liquid-glass" });
    const onMessage = (event: MessageEvent<WorkerMessage>) => {
      if (event.data.type === "error") started.failure = event.data.message;
      if (event.data.type === "ready") {
        started.ready = true;
        markReady();
      }
    };
    const onError = (event: ErrorEvent) => {
      event.preventDefault();
      started.failure = event.message || "The glass worker failed to start";
    };
    const started = {
      worker,
      desynchronized,
      ready: false,
      failure: null as string | null,
      detach: () => {
        worker.removeEventListener("message", onMessage);
        worker.removeEventListener("error", onError);
      },
    };
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    // Counting starts once a client that wants it adopts the worker (see createRenderClient).
    const start: PageMessage = { type: "start", desynchronized, telemetry: false };
    worker.postMessage(start, []);
    warm = started;
  } catch {
    // The render client tries again, and reports what fails.
  }
}

export interface RenderClient {
  attach(surface: number, canvas: HTMLCanvasElement): void;
  detach(surface: number): void;
  display(patch: DisplayListPatch, transfer: Transferable[]): void;
  frame(frame: Omit<FrameUpdate, "type">): void;
  /**
   * Frames posted and not yet presented; unbounded until the worker is ready. A frame posted
   * while it compiles would be drawn when it's done, showing the page as it was then.
   */
  inFlight(): number;
  onPresented(listener: (sequence: number, at: number) => void): () => void;
  /** What the worker measured behind surfaces it redrew (only readings that moved). */
  onBackdrop(listener: (readings: readonly BackdropReading[]) => void): () => void;
  dispose(): void;
}

/**
 * The page's side of the render worker. It starts the worker, hands it each surface's canvas
 * and forwards display list patches and frames. It counts frames posted against frames
 * presented so the pacer can keep at most a couple in flight.
 *
 * When the worker cannot draw (no OffscreenCanvas, no WebGL2 in workers, a shader that fails),
 * `onError` is called once and the client goes quiet: frames are dropped and nothing is ever
 * in flight, so the scene can show its fallback without stalling.
 */
export function createRenderClient(options: {
  desynchronized: boolean;
  telemetry: Telemetry;
  onError(message: string): void;
  /** The worker can draw: frames posted from now on show the page as it is. */
  onReady(): void;
}): RenderClient {
  const listeners = new Set<(sequence: number, at: number) => void>();
  const backdropListeners = new Set<(readings: readonly BackdropReading[]) => void>();
  /** Sequences posted and not yet presented, oldest first. The worker may skip some. */
  const pending: number[] = [];
  let worker: Worker | null = null;
  let failed = false;
  let ready = false;
  let unwatchTelemetry: (() => void) | null = null;
  let detachListeners: (() => void) | null = null;

  const fail = (message: string) => {
    if (failed) return;
    failed = true;
    pending.length = 0;
    detachListeners?.();
    detachListeners = null;
    worker?.terminate();
    worker = null;
    options.onError(message);
  };

  const post = (message: PageMessage, transfer: Transferable[] = []) => {
    if (!worker || failed) return false;
    worker.postMessage(message, transfer);
    return true;
  };

  if (!supported()) {
    // Reported after this call returns, so the caller has its handlers in place.
    queueMicrotask(() =>
      fail(
        "This browser cannot hand canvases to a worker (OffscreenCanvas), so glass cannot be drawn",
      ),
    );
  } else {
    try {
      // A worker already warming up is taken over; if its options don't match, dispose it instead
      // of leaving an orphaned worker alive.
      let adopted: typeof warm = null;
      if (warm) {
        const candidate = warm;
        warm = null;
        candidate.detach();
        if (candidate.desynchronized === options.desynchronized) adopted = candidate;
        else candidate.worker.terminate();
      }
      const created = adopted?.worker ?? new RenderWorker({ name: "liquid-glass" });
      worker = created;
      ready = adopted?.ready ?? false;
      if (adopted?.failure) queueMicrotask(() => fail(adopted.failure ?? ""));
      const onMessage = (event: MessageEvent<WorkerMessage>) => {
        const message = event.data;
        switch (message.type) {
          case "presented": {
            while (pending.length && (pending[0] ?? Infinity) <= message.sequence) pending.shift();
            // The worker stamps time on its own clock; bring it onto the page's.
            const at = message.at - performance.timeOrigin;
            for (const listener of listeners) listener(message.sequence, at);
            return;
          }
          case "backdrop":
            for (const listener of backdropListeners) listener(message.readings);
            return;
          case "telemetry":
            options.telemetry.merge(message.counters);
            return;
          case "error":
            fail(message.message);
            return;
          case "ready":
            ready = true;
            markReady();
            options.onReady();
            return;
        }
      };
      const onError = (event: ErrorEvent) => {
        event.preventDefault();
        fail(event.message || "The glass worker failed to start");
      };
      created.addEventListener("message", onMessage);
      created.addEventListener("error", onError);
      detachListeners = () => {
        created.removeEventListener("message", onMessage);
        created.removeEventListener("error", onError);
      };
      // The worker counts only while someone reads its counters: page reporting or a meter.
      const telemetry = options.telemetry;
      if (adopted) post({ type: "telemetry", enabled: telemetry.workerWanted });
      else
        post({
          type: "start",
          desynchronized: options.desynchronized,
          telemetry: telemetry.workerWanted,
        });
      unwatchTelemetry = telemetry.watchWorkerWanted((enabled) =>
        post({ type: "telemetry", enabled }),
      );
    } catch (error) {
      queueMicrotask(() => fail(error instanceof Error ? error.message : String(error)));
    }
  }

  return {
    attach(surface, canvas) {
      if (!worker || failed) return;
      let offscreen: OffscreenCanvas;
      try {
        offscreen = canvas.transferControlToOffscreen();
      } catch (error) {
        fail(error instanceof Error ? error.message : String(error));
        return;
      }
      post({ type: "attach", surface, canvas: offscreen }, [offscreen]);
    },
    detach(surface) {
      post({ type: "detach", surface });
    },
    display(patch, transfer) {
      if (!post({ type: "display", patch }, transfer)) {
        // Nobody will draw them: free the bitmaps now.
        for (const upload of patch.bitmaps) upload.image.close();
      }
    },
    frame(frame) {
      if (post({ type: "frame", ...frame })) pending.push(frame.sequence);
    },
    inFlight() {
      return ready || failed ? pending.length : Number.POSITIVE_INFINITY;
    },
    onPresented(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onBackdrop(listener) {
      backdropListeners.add(listener);
      return () => backdropListeners.delete(listener);
    },
    dispose() {
      const closing = worker;
      post({ type: "dispose" });
      detachListeners?.();
      detachListeners = null;
      unwatchTelemetry?.();
      unwatchTelemetry = null;
      worker = null;
      failed = true;
      pending.length = 0;
      listeners.clear();
      backdropListeners.clear();
      // If the worker was mid-compile or wedged before processing "dispose", ensure it terminates.
      if (closing && !ready) setTimeout(() => closing.terminate(), 2000);
    },
  };
}
