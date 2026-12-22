import type { GL } from "./gl";

/** A frame the GPU has not finished in this long no longer holds back the next. */
const GIVE_UP_MS = 200;

/**
 * The frames handed to the GPU and not finished yet.
 *
 * Drawing calls return long before the GPU has done the work, so on a device whose GPU can't keep
 * up nothing slows the worker down: frames pile up in the driver, each one shown later than the
 * last, and glass trails far behind the finger and the page. The worker asks here before it draws,
 * and while the GPU is behind it keeps only the newest frame waiting.
 */
export class Backlog {
  private readonly frames: { readonly sync: WebGLSync; readonly at: number }[] = [];

  constructor(private readonly gl: GL) {}

  /** The commands issued since the last call were a frame. */
  add(now: number): void {
    const gl = this.gl;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) return;
    this.frames.push({ sync, at: now });
    // A fence is only reached once it has been sent to the GPU.
    gl.flush();
  }

  /** Frames the GPU still has to finish. Never waits. */
  count(now: number): number {
    const gl = this.gl;
    const frames = this.frames;
    if (frames.length && gl.isContextLost()) frames.length = 0;
    for (let first = frames[0]; first; first = frames[0]) {
      if (
        now - first.at < GIVE_UP_MS &&
        gl.getSyncParameter(first.sync, gl.SYNC_STATUS) !== gl.SIGNALED
      )
        break;
      gl.deleteSync(first.sync);
      frames.shift();
    }
    return frames.length;
  }

  clear(): void {
    for (const { sync } of this.frames) this.gl.deleteSync(sync);
    this.frames.length = 0;
  }
}
