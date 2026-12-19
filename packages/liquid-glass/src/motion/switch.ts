/**
 * The lens follows the grab continuously. The track previews a binary choice,
 * and only release commits it. A tap carries the lifted lens to the other side.
 */

import { clamp } from "../core/geometry";
import { rubberBand } from "../core/rubber-band";
import { createSpring, springSet, springTo, stepSpring } from "../core/spring";
import { thumb as config, tunedHz } from "./constants";
import { createThumbMachine } from "./thumb";
import type { ThumbFrame } from "./thumb";

export interface SwitchLayout {
  /** The switch's width, px. */
  readonly width: number;
  /** How far the thumb travels from off to on, px. */
  readonly travel: number;
  readonly rtl: boolean;
}

export interface SwitchFrame extends ThumbFrame {
  /** 0 off, 1 on, with a little elastic travel past each end. */
  readonly position: number;
  /** The thumb's offset from its off place, px (negative in right-to-left). */
  readonly offset: number;
  /** The side to show as chosen: where a drag would land, else the checked state. */
  readonly on: boolean;
}

export interface SwitchMachine {
  layout(layout: SwitchLayout): void;
  /** The checked state from outside. Animated unless `animate` is false. */
  setChecked(checked: boolean, animate?: boolean): void;
  /** A press at `x` (px from the switch's left edge). */
  press(x: number, now: number): void;
  drag(x: number): void;
  /**
   * The press ended. With `commit`, returns the state the switch lands on: a drag lands where it
   * was taken, a tap toggles. Without, it returns to the current state and returns null.
   */
  release(commit: boolean, now: number): boolean | null;
  advance(dt: number, now: number): SwitchFrame;
  readonly pressed: boolean;
}

export function createSwitchMachine(
  checked: boolean,
  options: { reducedMotion?: () => boolean } = {},
): SwitchMachine {
  let layout: SwitchLayout = { width: 0, travel: 0, rtl: false };
  let current = checked;
  const position = createSpring(checked ? 1 : 0);
  const thumb = createThumbMachine(options);
  let drag: {
    x: number;
    origin: number;
    start: boolean;
    oppositeHalf: boolean;
    moved: boolean;
    landing: boolean;
  } | null = null;
  const reduced = () => options.reducedMotion?.() ?? false;

  const goTo = (target: number, dragging = false) => {
    if (reduced()) springSet(position, target);
    else if (position.active || target !== position.value)
      springTo(position, target, dragging ? config.follow : config.travel);
  };

  const landing = (x: number): boolean => {
    if (!drag) return current;
    if (!drag.oppositeHalf) return x >= layout.width / 2 !== layout.rtl;
    const delta = (x - drag.x) * (layout.rtl ? -1 : 1);
    return drag.start
      ? delta >= -layout.width * config.dragCommit
      : delta > layout.width * config.dragCommit;
  };

  return {
    get pressed() {
      return thumb.pressed;
    },
    layout(next) {
      layout = next;
    },
    setChecked(next, animate = true) {
      current = next;
      if (drag) return;
      if (animate) goTo(Number(next));
      else springSet(position, next ? 1 : 0);
    },
    press(x, now) {
      if (drag) return;
      const half = x >= layout.width / 2 !== layout.rtl;
      drag = {
        x,
        origin: position.value,
        start: current,
        oppositeHalf: half !== current,
        moved: false,
        landing: current,
      };
      thumb.press(now);
    },
    drag(x) {
      if (!drag) return;
      drag.moved ||= Math.abs(x - drag.x) > config.dragSlop;
      if (!drag.moved) return;
      drag.landing = landing(x);
      if (layout.travel <= 0) return;
      const delta = (x - drag.x) * (layout.rtl ? -1 : 1);
      const at = drag.origin + delta / layout.travel;
      const edge = clamp(at, 0, 1);
      const pull = reduced() ? 0 : rubberBand(at - edge, config.pullLimit);
      goTo(edge + pull, true);
    },
    release(commit, now) {
      const ended = drag;
      if (!ended) return null;
      drag = null;
      thumb.release(now);
      if (!commit) {
        goTo(Number(current));
        return null;
      }
      const result = ended.moved ? ended.landing : !current;
      goTo(Number(result));
      return result;
    },
    advance(dt, now) {
      if (reduced() && position.active) springSet(position, position.target);
      const direction = layout.travel * (layout.rtl ? -1 : 1);
      let left = Math.min(dt, 0.1);
      let frame: ThumbFrame;
      do {
        const h = Math.min(left, 1 / tunedHz);
        stepSpring(position, h);
        left -= h;
        frame = thumb.advance(h, now - left * 1000, position.value * direction);
      } while (left > 0);
      // Keep the rubber band under tension after the pointer stops. The value
      // still commits only once, and never leaves the two logical stops.
      const excess = position.value - clamp(position.value, 0, 1);
      const strain = Math.min(1, Math.abs(excess) / config.pullLimit);
      const offset = position.value * direction;
      return {
        ...frame,
        stretch: Math.min(
          config.stretchMax,
          frame.stretch + strain * frame.progress * config.stretchMax,
        ),
        position: position.value,
        offset,
        on: drag?.moved ? drag.landing : current,
        moving: position.active || frame.moving,
      };
    },
  };
}
