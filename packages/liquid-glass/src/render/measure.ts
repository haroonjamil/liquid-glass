import type { BackdropReading } from "../protocol";
import {
  beginProgram,
  createTarget,
  deleteTarget,
  finishProgram,
  type GL,
  type PendingProgram,
  type Target,
  uniforms,
} from "./gl";
import fullscreenVertex from "./shaders/fullscreen.vert.glsl?raw";
import measureFragment from "./shaders/measure.frag.glsl?raw";

/**
 * Measures what is behind each redrawn surface, on the GPU, and reads the numbers back without
 * stalling: every surface drawn in a frame writes one texel (mean luma, variation, bright share)
 * of a small target (one draw per backdrop measured), the frame ends with one `readPixels` into
 * a pixel buffer and a fence, and `collect` picks the result up once the GPU has passed the fence
 * (usually a few ms later).
 * The page turns readings into the surface's tone, dimming and shadow (core/adapt.ts).
 *
 * Picking a result up is still a round trip to the GPU process in Chromium, which waits behind
 * everything queued there, so readbacks are spaced out: glass that redraws every frame (content
 * scrolling under it) is measured a few times a second, which is as fast as its tone eases
 * anyway. A measurement that came too soon is kept and made once the gap has passed, so the last
 * thing behind a surface is always the one measured.
 */

/** Texels per row of the target; more surfaces than this in one frame wait for a later one. */
const WIDTH = 64;
/** Readbacks in flight at once; a frame that finds them all busy measures nothing. */
const BUFFERS = 3;
/** The least time between readbacks, ms. */
const READBACK_GAP_MS = 120;

interface Waiting {
  readonly backdrop: WebGLTexture;
  readonly box: readonly [number, number, number, number];
  readonly viewport: { width: number; height: number };
}

interface Readback {
  readonly buffer: WebGLBuffer;
  sync: WebGLSync | null;
  ids: number[];
}

export class BackdropMeter {
  private readonly program: WebGLProgram;
  private readonly u;
  private readonly target: Target;
  private readonly idle: Readback[] = [];
  private readonly pending: Readback[] = [];
  /** This frame's measurements, drawn at `flush`: texel x measures `ids[x]` over `queued[x]`. */
  private ids: number[] = [];
  private readonly queued: Waiting[] = [];
  private readonly boxes = new Float32Array(WIDTH * 4);
  private readonly bytes = new Uint8Array(WIDTH * 4);
  /** Measurements asked for too soon after the last readback, by surface. */
  private readonly waiting = new Map<number, Waiting>();
  /** Whether this frame's measurements are being gathered for a readback. */
  private gathering = false;
  private readAt = -Infinity;

  static begin(gl: GL): PendingProgram {
    return beginProgram(gl, "measure", fullscreenVertex, measureFragment);
  }

  constructor(
    private readonly gl: GL,
    pending?: PendingProgram,
  ) {
    this.program = finishProgram(gl, pending ?? BackdropMeter.begin(gl));
    this.u = uniforms(gl, this.program, ["uBackdrop", "uViewport", "uBoxes", "uOffset"] as const);
    gl.useProgram(this.program);
    gl.uniform1i(this.u.uBackdrop, 0);
    this.target = createTarget(gl, WIDTH, 1);
    for (let i = 0; i < BUFFERS; i += 1) {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, WIDTH * 4, gl.STREAM_READ);
      this.idle.push({ buffer, sync: null, ids: [] });
    }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  }

  /** Whether readbacks are waiting for the GPU. */
  get busy(): boolean {
    return this.pending.length > 0 || this.waiting.size > 0;
  }

  /**
   * Milliseconds until the worker should next call `collect()`, or -1 when idle. Avoids polling
   * every 4 ms while waiting out the 120 ms readback gap with no in-flight GPU fence.
   */
  nextPollMs(pollMs: number): number {
    if (this.pending.length > 0) return pollMs;
    if (this.waiting.size > 0 && this.idle.length > 0) {
      const remaining = READBACK_GAP_MS - (performance.now() - this.readAt);
      return Math.max(pollMs, Math.ceil(remaining));
    }
    return -1;
  }

  /**
   * Measure surface `id`'s backdrop over `box` (screen CSS px: left, top, right, bottom). The
   * measurement is drawn at `flush`, so `backdrop` must hold what it does now until then.
   */
  measure(
    id: number,
    backdrop: WebGLTexture,
    box: readonly [number, number, number, number],
    viewport: { width: number; height: number },
  ): void {
    if (box[2] - box[0] < 1 || box[3] - box[1] < 1) return;
    if (!this.gathering) {
      if (performance.now() - this.readAt < READBACK_GAP_MS || this.idle.length === 0) {
        this.waiting.set(id, { backdrop, box, viewport });
        return;
      }
      this.gathering = true;
    }
    // A full row: measured with a later readback.
    if (this.ids.length >= WIDTH) {
      this.waiting.set(id, { backdrop, box, viewport });
      return;
    }
    this.waiting.delete(id);
    this.ids.push(id);
    this.queued.push({ backdrop, box, viewport });
  }

  /** Drop measurements still waiting: the backdrops they would read are going away. */
  forget(): void {
    this.waiting.clear();
    this.queued.length = 0;
    this.ids = [];
    this.gathering = false;
  }

  /** Draw this frame's measurements and start reading them back. */
  flush(): void {
    this.gathering = false;
    if (!this.ids.length) return;
    this.readAt = performance.now();
    const readback = this.idle.pop();
    if (!readback) {
      this.ids = [];
      this.queued.length = 0;
      return;
    }
    const gl = this.gl;
    this.draw();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target.framebuffer);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, readback.buffer);
    // The whole row, read back whole: a partial read leaves the driver's readback copy unused.
    gl.readPixels(0, 0, WIDTH, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    readback.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    readback.ids = this.ids;
    this.ids = [];
    this.pending.push(readback);
    gl.flush();
  }

  /** One draw per run of measurements reading the same backdrop: texel x measures box x. */
  private draw(): void {
    const gl = this.gl;
    const queued = this.queued;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target.framebuffer);
    gl.viewport(0, 0, WIDTH, 1);
    gl.enable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    for (let start = 0; start < queued.length;) {
      const first = queued[start]!;
      let end = start + 1;
      while (end < queued.length) {
        const next = queued[end]!;
        if (
          next.backdrop !== first.backdrop ||
          next.viewport.width !== first.viewport.width ||
          next.viewport.height !== first.viewport.height
        )
          break;
        end += 1;
      }
      const count = end - start;
      for (let index = 0; index < count; index += 1) {
        const box = queued[start + index]!.box;
        const o = index * 4;
        this.boxes[o] = box[0];
        this.boxes[o + 1] = box[1];
        this.boxes[o + 2] = box[2];
        this.boxes[o + 3] = box[3];
      }
      gl.scissor(start, 0, count, 1);
      gl.bindTexture(gl.TEXTURE_2D, first.backdrop);
      gl.uniform2f(this.u.uViewport, first.viewport.width, first.viewport.height);
      gl.uniform1i(this.u.uOffset, start);
      gl.uniform4fv(this.u.uBoxes, this.boxes, 0, count * 4);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      start = end;
    }
    queued.length = 0;
  }

  /** Readings whose readback has completed, oldest first. Never waits. */
  collect(): BackdropReading[] {
    const gl = this.gl;
    if (gl.isContextLost()) return [];
    // Measurements that came too soon are made now, on the backdrops of the last frame drawn.
    if (
      this.waiting.size > 0 &&
      this.idle.length > 0 &&
      performance.now() - this.readAt >= READBACK_GAP_MS
    ) {
      const waiting = [...this.waiting];
      this.waiting.clear();
      for (const [id, { backdrop, box, viewport }] of waiting)
        this.measure(id, backdrop, box, viewport);
      this.flush();
    }
    const readings: BackdropReading[] = [];
    const bytes = this.bytes;
    while (this.pending.length) {
      if (gl.isContextLost()) break;
      const readback = this.pending[0]!;
      const sync = readback.sync;
      if (sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED) break;
      this.pending.shift();
      if (sync) gl.deleteSync(sync);
      readback.sync = null;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, readback.buffer);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, bytes);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      readback.ids.forEach((id, index) => {
        readings.push({
          id,
          luma: (bytes[index * 4] ?? 0) / 255,
          contrast: (bytes[index * 4 + 1] ?? 0) / 255,
          bright: (bytes[index * 4 + 2] ?? 0) / 255,
          detail: (bytes[index * 4 + 3] ?? 0) / 255,
        });
      });
      readback.ids = [];
      this.idle.push(readback);
    }
    return readings;
  }

  dispose(): void {
    const gl = this.gl;
    for (const readback of [...this.idle, ...this.pending]) {
      if (readback.sync) gl.deleteSync(readback.sync);
      gl.deleteBuffer(readback.buffer);
    }
    this.idle.length = 0;
    this.pending.length = 0;
    deleteTarget(gl, this.target);
    gl.deleteProgram(this.program);
  }
}
