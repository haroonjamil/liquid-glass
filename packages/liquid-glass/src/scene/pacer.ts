/**
 * The frame loop.
 *
 * Everywhere but iOS it is plain requestAnimationFrame: one tick per display frame.
 *
 * On iOS (where `GestureEvent` exists) every other display frame at most is glass, 60 a second. A
 * phone can draw it at 120, but not for long: once warm, or with a page of content that moves
 * under the glass, frames start to miss their refresh, and glass that shows 40 to 100 times a
 * second by turns looks worse than an even 60. An iPhone 15 Pro (iOS 27) holds 60.
 *
 * There the loop runs on MessageChannel + setTimeout, phase-locked to an empty rAF loop: rAF
 * timestamps give the display's vsync phase, and ticks are scheduled on a grid of two samples per
 * frame (every 8.33 ms) from 1 ms before it. The first sample of each frame draws and the second
 * only reads input. The worker holds each frame until a set time after vsync, so frames reach the
 * compositor at an even pace whatever they took to draw. Motion is computed for the frame's place
 * on the grid instead of the moment its timer fired, so frames an even 16.7 ms apart on screen
 * also hold positions an even 16.7 ms apart. At most two frames are in flight (posted − presented),
 * so the worker never queues stale frames.
 *
 * With nothing moving for 400 ms the loop parks: no timers, no rAF. It wakes on any request,
 * and an IntersectionObserver tripwire wakes it as soon as the page scrolls. The empty rAF loop is
 * held for another second after parking, so a quick follow-up gesture knows the phase.
 */

import { TelemetryCounter, frameGapMs } from "./telemetry";
import type { Telemetry } from "./telemetry";
import { createTripwire } from "./tripwire";

export const loop = {
  /** The fastest the loop draws, and what it draws at on iOS. */
  maxHz: 120,
  iosHz: 60,
  /** On iOS: how often input is read per frame drawn. */
  samplesPerFrame: 2,
  /**
   * When frames are drawn, ms after vsync, and how long after that the worker shows them, if they
   * are drawn by then. What counts is that every frame is shown in time for the same refresh: on
   * an iPhone 15 Pro (iOS 27) those shown 0 to 5 ms after vsync all were, and of those shown 6 to
   * 8 ms after it some came a refresh later than the others, which looks like dropped frames. So
   * light frames wait for the middle of that time, and a heavy one has until its end.
   */
  afterVsyncMs: -1,
  showAfterMs: 3,
  /** Timers can fire a little early, and iOS rounds `performance.now()` to 1 ms. */
  slackMs: 1.5,
  /** On iOS, the rAF loop that says where vsync is runs on this long after the loop parks. */
  holdMs: 1000,
  parkAfterMs: 400,
  framesInFlight: 2,
  /** Keep real time at 30 Hz and across missed frames. Bound long stalls
   * to the 100 ms window used by the substepped motion machines. */
  stepCapMs: 100,
} as const;

/** Draws at least three quarters of a frame apart are a frame apart, give or take a late timer. */
const minGapMs = (hz: number) => (1000 / hz) * 0.75;

/** 6.25 ms. */
export const minFrameMs = minGapMs(loop.maxHz);

const frameMs = 1000 / loop.iosHz;

/** Time between samples on the iOS grid: 8.33 ms. */
const sampleMs = frameMs / loop.samplesPerFrame;

/**
 * Where the display's frames fall on the page's clock. rAF timestamps are rounded to 1 ms and a
 * busy page takes them late, so the phase is averaged over the last ten or so (as an angle, since
 * it wraps around every frame).
 */
export function createFrameClock() {
  let x = 0;
  let y = 0;
  /** The start of some frame's grid. */
  const anchor = () => (Math.atan2(y, x) / (2 * Math.PI)) * frameMs + loop.afterVsyncMs;
  return {
    see(vsyncAt: number) {
      const angle = (2 * Math.PI * (vsyncAt % frameMs)) / frameMs;
      x = x * 0.9 + Math.cos(angle);
      y = y * 0.9 + Math.sin(angle);
    },
    /** The time of the frame that is due at `now`: the same for every sample inside it. */
    frameAt(now: number): number {
      const from = anchor();
      return from + Math.floor((now - from + loop.slackMs) / frameMs) * frameMs;
    },
    /** The first sample at or after `at`. */
    sampleAfter(at: number): number {
      const from = anchor();
      return from + Math.ceil((at - from) / sampleMs) * sampleMs;
    },
    /** The last sample at or before `at`. */
    sampleBefore(at: number): number {
      const from = anchor();
      return from + Math.floor((at - from) / sampleMs) * sampleMs;
    },
  };
}

export interface PacerOptions {
  /** Use the phase-locked timer loop, at `loop.iosHz`: on iOS WebKit. */
  readonly gesture: boolean;
  readonly telemetry: Telemetry;
  /** Read inputs for this tick (controllers). Runs every tick, drawn or not. */
  sample(now: number): void;
  /**
   * `draw`: something changed or is moving, so a frame is due. `awake`: keep ticking even
   * without drawing (a finger is down, the page may still be scrolling).
   */
  wants(now: number): { draw: boolean; awake: boolean };
  /** Frames posted and not yet presented. */
  inFlight(): number;
  /** Draw a frame; `dt` is seconds of motion to advance. Returns whether a frame was posted. */
  draw(now: number, dt: number): boolean;
  /** Advance motion without posting a frame, while the worker is behind. */
  step(now: number, dt: number): void;
  /** The loop is parking. */
  park(): void;
}

export interface Pacer {
  wake(): void;
  /** Draw now, without waiting for the next frame: the first frame of a scene that just started. */
  drawNow(): void;
  /** Keep the clock in step with the display regardless of motion (a finger is down). */
  pin(pinned: boolean): void;
  readonly running: boolean;
  destroy(): void;
}

export function createPacer(options: PacerOptions): Pacer {
  const { gesture, telemetry } = options;
  const minFrame = gesture ? minGapMs(loop.iosHz) : minFrameMs;
  const channel = gesture ? new MessageChannel() : null;
  let destroyed = false;
  let running = false;
  let frame = 0;
  let portTimer = 0;
  const clearPortTimer = () => {
    if (!portTimer) return;
    window.clearTimeout(portTimer);
    portTimer = 0;
  };
  let target = -Infinity;
  let messagePending = false;
  let activeAt = 0;
  let lastDrawAt = -Infinity;
  let lastStepAt = performance.now();
  let lastPollAt = -Infinity;
  let wanted = false;
  let woken = false;
  // The empty rAF loop on iOS, which says where vsync is.
  const vsync = { active: false, pinned: false, frame: 0, hold: 0 };
  const clock = createFrameClock();

  // ------------------------------------------------------------------------------------------
  // Vsync (iOS)
  // ------------------------------------------------------------------------------------------

  const onVsync = (at: number) => {
    if (!vsync.active || destroyed) return;
    clock.see(at);
    vsync.frame = requestAnimationFrame(onVsync);
  };
  const stopVsync = () => {
    window.clearTimeout(vsync.hold);
    cancelAnimationFrame(vsync.frame);
    vsync.active = false;
  };
  const startVsync = () => {
    if (!gesture || destroyed) return;
    window.clearTimeout(vsync.hold);
    if (vsync.active) return;
    vsync.active = true;
    vsync.frame = requestAnimationFrame(onVsync);
  };
  const holdVsync = () => {
    if (!vsync.active || vsync.pinned) return;
    window.clearTimeout(vsync.hold);
    vsync.hold = window.setTimeout(stopVsync, loop.holdMs);
  };

  // ------------------------------------------------------------------------------------------
  // Ticks
  // ------------------------------------------------------------------------------------------

  const park = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    clearPortTimer();
    running = false;
    options.park();
    tripwire?.arm();
    holdVsync();
  };

  const tick = (vsyncAt?: number, immediate = false) => {
    frame = 0;
    if (destroyed || !running) return;
    // On rAF, use the frame's own timestamp: callbacks can run a couple of ms late after other
    // work, and measured by the clock a late tick followed by an on-time one would look closer
    // than `minFrame` and skip a frame. The timestamps are a whole display frame apart, as are the
    // frame times of the iOS grid.
    const now = vsyncAt ?? (gesture ? clock.frameAt(performance.now()) : performance.now());
    options.sample(now);
    if (!immediate) {
      if (wanted && now - lastDrawAt < minFrame && now - lastStepAt < minFrame) {
        schedule();
        return;
      }
      if (!wanted && !woken && now - lastPollAt < minFrame && now - activeAt <= loop.parkAfterMs) {
        lastStepAt = Math.max(lastStepAt, now);
        schedule();
        return;
      }
    }
    woken = false;
    lastPollAt = now;
    const { draw: wants, awake } = options.wants(now);
    const dt = Math.min(Math.max(0, now - lastStepAt), loop.stepCapMs) / 1000;
    if (
      wants &&
      (immediate || now - lastDrawAt >= minFrame) &&
      options.inFlight() < loop.framesInFlight
    ) {
      lastStepAt = Math.max(lastStepAt, now);
      const previous = lastDrawAt;
      lastDrawAt = now;
      if (options.draw(now, dt)) {
        telemetry.tick(TelemetryCounter.frame);
        // A gap only counts while motion was continuous across it.
        if (wanted && now - previous >= frameGapMs && Number.isFinite(previous))
          telemetry.tick(TelemetryCounter.gap, now - previous);
      }
      activeAt = now;
    } else if (wants && now - lastStepAt >= minFrame) {
      // The worker is behind, or still compiling its first frame: motion keeps time, and the next
      // posted frame shows where it got to instead of motion freezing until the worker catches up.
      lastStepAt = now;
      options.step(now, dt);
      activeAt = now;
    } else if (!wants && !awake) {
      // Idle time must not count as motion when something starts again.
      lastStepAt = Math.max(lastStepAt, now);
    }
    wanted = wants;
    if (!wants && !awake && now - activeAt > loop.parkAfterMs) park();
    else schedule();
  };

  const schedule = () => {
    if (destroyed) return;
    if (!channel) frame = requestAnimationFrame(tick);
    else if (!messagePending) {
      messagePending = true;
      channel.port2.postMessage(0);
    }
  };

  if (channel) {
    channel.port1.addEventListener("message", () => {
      messagePending = false;
      if (destroyed || !running) return;
      const now = performance.now();
      const next = clock.sampleAfter(target + sampleMs / 2);
      clearPortTimer();
      // If rendering or a busy event queue ran past a sample, read input now.
      // Rounding up again here loses a whole slot, often the one due to draw.
      // Skip older slots after a stall instead of replaying them in a burst.
      if (next <= now) {
        target = clock.sampleBefore(now);
        tick();
        return;
      }
      target = next;
      portTimer = window.setTimeout(
        () => {
          portTimer = 0;
          tick();
        },
        Math.max(0, target - now),
      );
    });
    channel.port1.start();
  }

  const tripwire = createTripwire(() => pacer.wake());

  // A hidden page draws nothing; coming back wakes the loop to catch up.
  const onVisibility = () => {
    if (document.visibilityState === "visible") pacer.wake();
    else if (running) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      clearPortTimer();
      running = false;
      stopVsync();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);

  const pacer: Pacer = {
    get running() {
      return running;
    },
    drawNow() {
      if (destroyed || document.visibilityState === "hidden") return;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      clearPortTimer();
      activeAt = performance.now();
      target = activeAt;
      woken = true;
      startVsync();
      running = true;
      tick(undefined, true);
    },
    wake() {
      if (destroyed || document.visibilityState === "hidden") return;
      activeAt = performance.now();
      woken = true;
      startVsync();
      if (running) return;
      // Parked time is not motion time, and no gap spans it.
      lastStepAt = performance.now();
      target = -Infinity;
      wanted = false;
      running = true;
      schedule();
    },
    pin(pinned) {
      vsync.pinned = pinned;
      if (pinned) startVsync();
      else if (!running) holdVsync();
    },
    destroy() {
      destroyed = true;
      running = false;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      clearPortTimer();
      stopVsync();
      channel?.port1.close();
      channel?.port2.close();
      tripwire?.destroy();
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
  return pacer;
}
