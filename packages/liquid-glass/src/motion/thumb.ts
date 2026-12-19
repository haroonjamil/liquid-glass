/** Switch lift and shared geometry for glass thumbs. */

import type { Rect, Shape } from "../protocol";
import { clamp, resolveRadii, scaleRect } from "../core/geometry";
import { createSpring, springSet, springTo, stepSpring } from "../core/spring";
import { slider, thumb as config } from "./constants";
import { createLift, liftMoving, liftPress, liftRelease, stepLift } from "./lift";
import { shape } from "./shape";

export interface ThumbFrame {
  /** 0..1: how far the thumb has lifted into its lens. */
  readonly progress: number;
  /** Stretch along the path, as a fraction of the lifted length. */
  readonly stretch: number;
  /** Visual shift from the fill along the screen axis, in px. */
  readonly lensOffset?: number;
  readonly moving: boolean;
}

export interface ThumbMachine {
  press(now: number): void;
  release(now: number): void;
  /** `position` is where the thumb is along its path (px), for its speed. */
  advance(dt: number, now: number, position: number): ThumbFrame;
  readonly pressed: boolean;
}

export function createThumbMachine(options: { reducedMotion?: () => boolean } = {}): ThumbMachine {
  const lift = createLift();
  const stretch = createSpring();
  let pressed = false;
  let lastTime = 0;
  let fallAt: number | null = null;
  let lastPosition: number | null = null;

  return {
    get pressed() {
      return pressed;
    },
    press(now) {
      if (pressed) return;
      pressed = true;
      lastTime = now;
      fallAt = now + config.minLiftMs;
      liftPress(lift, config.lift);
    },
    release(now) {
      if (!pressed) return;
      pressed = false;
      fallAt = Math.max(now, fallAt ?? now);
    },
    advance(dt, now, position) {
      const reduced = options.reducedMotion?.() ?? false;
      if (reduced) {
        springSet(lift.value, pressed ? 1 : 0);
        lift.phase = pressed ? "peaked" : "resting";
        springSet(stretch, 0);
        fallAt = null;
      } else {
        // Split a frame at lift-off so a fast click still shows the whole rise.
        if (!pressed && fallAt !== null && now >= fallAt) {
          stepLift(lift, Math.max(0, fallAt - lastTime) / 1000, config.lift);
          liftRelease(lift, config.lift);
          lastTime = fallAt;
          fallAt = null;
        }
        stepLift(lift, Math.max(0, now - lastTime) / 1000, config.lift);
      }
      lastTime = now;
      const progress = clamp(lift.value.value, 0, 1);
      const speed = lastPosition !== null && dt > 0 ? Math.abs(position - lastPosition) / dt : 0;
      lastPosition = position;
      const target = Math.min(config.stretchMax, speed * config.stretchPerSpeed) * progress;
      if (!reduced && progress > 0) {
        if (target !== stretch.target) springTo(stretch, target, config.stretchSpring);
        stepSpring(stretch, dt);
      } else if (stretch.active || stretch.value !== 0) springSet(stretch, 0);
      return {
        progress,
        stretch: clamp(stretch.value, -config.stretchMax, config.stretchMax) * progress,
        moving: liftMoving(lift) || (!pressed && fallAt !== null) || stretch.active,
      };
    },
  };
}

/** Which control a thumb belongs to: their lenses grow differently. */
export type ThumbKind = "switch" | "slider";

/** The lens around a thumb of `size`, in the thumb's px. */
export function thumbLensRect(
  size: { width: number; height: number },
  frame: ThumbFrame,
  vertical = false,
  kind: ThumbKind = "switch",
): Rect {
  const length = vertical ? size.height : size.width;
  const thickness = vertical ? size.width : size.height;
  const offset = frame.lensOffset ?? 0;
  const growAlong =
    (kind === "slider" ? slider.growX * length : config.growX * thickness) * frame.progress;
  const growAcross = (kind === "slider" ? slider.growY : config.growY) * thickness * frame.progress;
  const grown: Rect = vertical
    ? {
        x: -growAcross,
        y: offset - growAlong,
        width: size.width + growAcross * 2,
        height: size.height + growAlong * 2,
      }
    : {
        x: offset - growAlong,
        y: -growAcross,
        width: size.width + growAlong * 2,
        height: size.height + growAcross * 2,
      };
  const along = 1 + frame.stretch;
  const across = 1 / along;
  return vertical ? scaleRect(grown, across, along) : scaleRect(grown, along, across);
}

/** The thumb's lens as a shape, or nothing while the thumb rests. */
export function thumbShapes(
  size: { width: number; height: number },
  frame: ThumbFrame,
  vertical = false,
  kind: ThumbKind = "switch",
): Shape[] {
  if (frame.progress <= 0.001) return [];
  const rect = thumbLensRect(size, frame, vertical, kind);
  return [
    shape(kind === "slider" ? "slider" : "thumb", rect, resolveRadii("capsule", rect), {
      alpha: Math.min(1, frame.progress),
      lift: frame.progress,
    }),
  ];
}
