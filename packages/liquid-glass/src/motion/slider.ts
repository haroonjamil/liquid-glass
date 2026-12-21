/**
 * The value changes as soon as the pointer moves. The glass can rock slightly
 * around the end of the fill without bouncing the value or the track.
 */

import { clamp } from "../core/geometry";
import { rubberBand } from "../core/rubber-band";
import { createSpring, springSet, springTo, stepRate, stepSpring } from "../core/spring";
import type { SpringParams } from "../core/spring";
import { createDeform, deformMoving, stepDeform } from "./deform";
import { slider, tunedHz } from "./constants";
import { createLift, liftMoving, liftPress, liftRelease, stepLift } from "./lift";
import type { ThumbFrame } from "./thumb";

export { snapValue, valueAt, valueFraction } from "./range";
export type { SliderRange } from "./range";

export interface SliderFrame extends ThumbFrame {
  /** Visual position along the rail, in px, before pulling past an end. */
  readonly position: number;
  readonly pull: number;
  readonly lensOffset: number;
}

export interface SliderMachine {
  press(now: number, rtl?: boolean, direct?: boolean, weight?: number): void;
  release(now: number): void;
  /** Both the snapped position and the optional excess beyond an end are in px. */
  advance(dt: number, now: number, position: number, excess?: number): SliderFrame;
  readonly pressed: boolean;
}

export function createSliderMachine(
  options: { reducedMotion?: () => boolean } = {},
): SliderMachine {
  const lift = createLift();
  const travel = createSpring();
  const pull = createSpring();
  const { deform } = slider;
  const still = { value: 0, rate: 0 };
  let velocity = still;
  const shape = createDeform();
  let direction = 1;
  let pressed = false;
  let direct = false;
  let follow: SpringParams = slider.follow;
  let initialized = false;
  let liftAt = 0;

  return {
    get pressed() {
      return pressed;
    },
    press(now, rtl = false, followTouch = false, weight) {
      if (pressed) return;
      // Pick the response once per drag so a prop change can't interrupt a gesture.
      // Keep the standard velocity signal for deformation even in direct mode.
      const factor =
        weight !== undefined && Number.isFinite(weight) ? clamp(weight, 0, 2) : followTouch ? 0 : 1;
      if (direct && factor > 0) springSet(travel, travel.target);
      direct = factor === 0;
      follow =
        direct || factor === 1
          ? slider.follow
          : {
              ...slider.follow,
              // Keep sub-frame responses numerically stable near zero.
              response: Math.max(0.001, slider.follow.response * factor),
            };
      pressed = true;
      direction = rtl ? -1 : 1;
      liftAt = now;
      liftPress(lift, slider.lift);
    },
    release(now) {
      if (!pressed) return;
      pressed = false;
      stepLift(lift, Math.max(0, now - liftAt) / 1000, slider.lift);
      liftAt = now;
      liftRelease(lift, slider.lift);
    },
    advance(dt, now, position, excess = 0) {
      const reduced = options.reducedMotion?.() ?? false;
      if (reduced) {
        springSet(lift.value, pressed ? 1 : 0);
        lift.phase = pressed ? "peaked" : "resting";
        springSet(pull, 0);
      } else {
        // The frame loop caps dt for continuous input. Time the short lift
        // from the actual press, even if a frame was missed.
        stepLift(lift, Math.max(0, now - liftAt) / 1000, slider.lift);
        liftAt = Math.max(liftAt, now);
        const edge = pressed ? rubberBand(excess, slider.pullLimit) : 0;
        if (edge !== pull.target) springTo(pull, edge, slider.edge);
        stepSpring(pull, dt);
      }

      const progress = clamp(lift.value.value, 0, 1);
      // Integrate the follower and both secondary springs on the same clock.
      // Let the glass finish ringing after travel has reached its destination.
      if (!initialized || reduced || (!pressed && !travel.active && !liftMoving(lift))) {
        springSet(travel, position);
      } else if (position !== travel.target) springTo(travel, position, follow);
      initialized = true;
      if (reduced || progress === 0) {
        stepSpring(travel, dt);
        velocity = still;
        shape.stretch = shape.rate = shape.pace = 0;
      } else {
        // Interpolate the two frame samples. Sampling intermediate peaks of
        // a stepped input would add artificial lag during constant-speed drags.
        const duration = Math.min(dt, 0.1);
        const previous = travel.velocity;
        stepSpring(travel, duration);
        for (let left = duration; left > 0; left -= 1 / tunedHz) {
          const h = Math.min(left, 1 / tunedHz);
          const speed = travel.velocity + (previous - travel.velocity) * (left / duration);
          velocity = stepRate(velocity.value, velocity.rate, speed * direction, deform.spring, h);
          stepDeform(shape, speed, deform, h);
        }
        // Once the fill stops, judge the remaining wobble in visible pixels.
        if (
          !travel.active &&
          Math.abs(velocity.value * deform.lag) < 0.01 &&
          Math.abs(velocity.rate * deform.lag) < 0.1
        )
          velocity = still;
      }
      const speed = travel.velocity * direction;
      const offset = clamp(
        (velocity.value - speed) * deform.lag,
        -deform.maxOffset,
        deform.maxOffset,
      );
      // Holding beyond an end keeps the lens elongated even after the pointer stops.
      const strain = Math.abs(pull.value) / slider.pullLimit;
      const stretch = clamp(
        shape.stretch + strain * slider.pullStretch,
        deform.narrowest,
        deform.widest,
      );
      return {
        progress,
        // Direct input positions the lens immediately. Keep the follower for
        // deformation only, including its release tail, so there is no snap back.
        position: direct ? position : travel.value,
        lensOffset: offset * progress,
        pull: pull.value,
        stretch: stretch * progress,
        moving:
          liftMoving(lift) ||
          travel.active ||
          pull.active ||
          deformMoving(shape) ||
          velocity !== still,
      };
    },
  };
}
