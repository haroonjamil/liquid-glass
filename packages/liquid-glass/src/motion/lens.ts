/**
 * The tab bar's selection, as a pure state machine: events in, one frame of shapes out.
 *
 * The same lift drives the pill, magnification and rim, so a second press can interrupt
 * the handoff in either direction. A floating bar also swells and follows an outward pull.
 * Both profiles grow by an inset based on height, independently of the width of the tab.
 *
 * The constants are in `constants.ts`. Segments can be of any width: the lens
 * position is its centre along the bar, and its rest size is interpolated between segments.
 */

import type { Radii, Rect, Rgba, Shape } from "../protocol";
import type { Box, RadiusSpec } from "../core/geometry";
import { clamp, fromBox, resolveRadii, scaleRadii } from "../core/geometry";
import { createSpring, springSet, springTo, stepSpring } from "../core/spring";
import type { Spring, SpringParams } from "../core/spring";
import {
  lens as config,
  lensHover,
  segmentedDeform,
  segmentedLens,
  segmentedSquashAcross,
  stretch,
  tabDrag,
  tabTap,
  tabSquashAcross,
  tunedHz,
} from "./constants";
import { createDeform, deformMoving, stepDeform } from "./deform";
import type { Deform } from "./deform";
import {
  createLift,
  createPressLight,
  liftMoving,
  liftPress,
  liftRelease,
  lightMoving,
  lightPress,
  lightRelease,
  stepLift,
  stepLight,
} from "./lift";
import type { Lift, PressLight } from "./lift";
import { shape } from "./shape";
import { createPull, pullMoving, pullRelease, pullToward, stepPull, stretchedBox } from "./stretch";
import type { Pull } from "./stretch";

export interface LensLayout {
  /** The bar in its own px, usually (0, 0, width, height). */
  readonly bar: Rect;
  /** Each segment's resting pill in bar px, in order along the bar. */
  readonly segments: readonly Rect[];
  /** Segments a drag must not settle on. */
  readonly disabled?: readonly boolean[];
  /** Device pixels per CSS px. */
  readonly dpr: number;
}

export interface LensFrame {
  /** The bar, grown and stretched by the press. */
  readonly bar: Rect;
  readonly barLight: number;
  readonly pill: Rect;
  readonly pillAlpha: number;
  readonly lens: Rect;
  readonly lensAlpha: number;
  /** 0..1: how lifted the lens is (drives magnification and shadow). */
  readonly lift: number;
  /** The lens's centre magnification. */
  readonly magnify: number;
  /** The faint pill on the hovered segment, null while there is none to draw. */
  readonly hoverPill: Rect | null;
  readonly hoverAlpha: number;
  readonly selected: number;
  readonly moving: boolean;
}

type Touch =
  | { readonly phase: "idle" }
  | { readonly phase: "pressed"; readonly index: number }
  | { readonly phase: "dragging"; readonly index: number }
  | { readonly phase: "settling" };

interface State {
  selected: number;
  touch: Touch;
  finger: { originX: number; drag: number; pointerY: number | null };
  /** The lens centre along the bar. */
  readonly x: Spring;
  readonly lift: Lift;
  readonly bar: {
    readonly grow: Spring;
    readonly pull: Pull;
    readonly light: PressLight;
  };
  readonly deform: Deform;
  /** Signed momentum carried from the lifted tab into the resting pill. */
  readonly landing: Spring;
  /** The segment under a hovering pointer, and its pill's opacity and centre along the bar. */
  readonly hover: { index: number | null; readonly alpha: Spring; readonly x: Spring };
  /** When the last press began, ms. */
  pressedAt: number;
  /** A tap that moved the selection lets the lift fall at this time (ms); null when not held. */
  liftHoldUntil: number | null;
}

export interface LensMachine {
  /** New measurements. Without a touch the lens stays on the selected segment. */
  layout(layout: LensLayout): void;
  /** A pointer hovers over segment `index`, or over none (null). */
  hover(index: number | null): void;
  /**
   * A finger or pointer went down on segment `index` at `point` (bar px); `now` is
   * performance.now() in ms.
   */
  press(index: number, point: { x: number; y: number }, now?: number): void;
  /** The finger moved (bar px). */
  move(point: { x: number; y: number }): void;
  /**
   * The finger lifted. With `commit` the lens settles on the nearest segment after a drag, or
   * on the pressed one after a tap; without, it returns to the selection. Returns the segment
   * now selected. `now` is performance.now() in ms.
   */
  release(commit: boolean, now?: number): number;
  /** The selection changed from outside (keyboard, a controlled value). */
  select(index: number, animate?: boolean): void;
  /** Advance by `dt` seconds; `now` is performance.now() in ms. */
  advance(dt: number, now: number): LensFrame;
  readonly selected: number;
  readonly touching: boolean;
  readonly dragging: boolean;
}

/**
 * "tabBar": a floating tab bar (the bar swells, the lens trails the finger on a soft spring and
 * squashes with speed). "segmented": a segmented control (`segmentedLens`).
 */
export type LensProfile = "tabBar" | "segmented";

export function createLensMachine(
  initial: LensLayout,
  selected: number,
  options: { reducedMotion?: () => boolean; profile?: LensProfile } = {},
): LensMachine {
  let layout = initial;
  const reduced = () => options.reducedMotion?.() ?? false;
  const quiet = options.profile === "segmented";
  const springs = quiet ? segmentedLens : config;
  const { minLiftMs, magnify, outsetAlong, outsetAcross } = springs;
  const travel = (target: number, spring: SpringParams) => {
    if (reduced()) springSet(state.x, target);
    else springTo(state.x, target, spring);
  };

  const centre = (index: number): number => {
    const seg = layout.segments[clamp(index, 0, Math.max(0, layout.segments.length - 1))];
    return seg ? seg.x + seg.width / 2 : layout.bar.x + layout.bar.width / 2;
  };
  const reversed = () => centre(0) > centre(layout.segments.length - 1);
  const first = () => centre(reversed() ? layout.segments.length - 1 : 0);
  const last = () => centre(reversed() ? 0 : layout.segments.length - 1);

  /** The resting pill size and vertical centre where the lens is, interpolated between segments. */
  const faceAt = (x: number): { width: number; height: number; y: number } => {
    const segs = layout.segments;
    const fallback = {
      width: layout.bar.height,
      height: layout.bar.height,
      y: layout.bar.y + layout.bar.height / 2,
    };
    if (segs.length === 0) return fallback;
    const rtl = reversed();
    const at = (i: number) => {
      const s = segs[rtl ? segs.length - 1 - i : i] ?? segs[0]!;
      return { c: s.x + s.width / 2, width: s.width, height: s.height, y: s.y + s.height / 2 };
    };
    let lower = at(0);
    if (x <= lower.c || segs.length === 1) return lower;
    for (let i = 1; i < segs.length; i += 1) {
      const upper = at(i);
      if (x <= upper.c) {
        const t = upper.c > lower.c ? (x - lower.c) / (upper.c - lower.c) : 0;
        return {
          width: lower.width + (upper.width - lower.width) * t,
          height: lower.height + (upper.height - lower.height) * t,
          y: lower.y + (upper.y - lower.y) * t,
        };
      }
      lower = upper;
    }
    return lower;
  };

  const nearest = (x: number): number => {
    let best = state.selected;
    let distance = Infinity;
    layout.segments.forEach((_, i) => {
      if (layout.disabled?.[i]) return;
      const d = Math.abs(centre(i) - x);
      if (d < distance) {
        distance = d;
        best = i;
      }
    });
    return best;
  };

  const state: State = {
    selected,
    touch: { phase: "idle" },
    finger: { originX: 0, drag: 0, pointerY: null },
    x: createSpring(centre(selected)),
    lift: createLift(),
    bar: {
      grow: createSpring(0),
      pull: createPull(),
      light: createPressLight(),
    },
    deform: createDeform(),
    landing: createSpring(),
    hover: { index: null, alpha: createSpring(0), x: createSpring(centre(selected)) },
    pressedAt: 0,
    liftHoldUntil: null,
  };

  const touching = () => state.touch.phase === "pressed" || state.touch.phase === "dragging";

  const releaseLift = () => {
    state.liftHoldUntil = null;
    liftRelease(state.lift, springs.lift);
  };

  const stepLanding = (speed: number, dt: number) => {
    const { landing } = state;
    const { lag, spring } = config.landing;
    // Never clamp to a moving target. Doing so would discard momentum
    // whenever a frame happens to straddle the falling velocity curve.
    if (speed !== 0 || landing.target !== 0) springTo(landing, speed * lag, spring);
    if (!landing.active) return;
    const previous = landing.value;
    stepSpring(landing, dt);
    if (speed !== 0) return;
    const crossed = previous * landing.value < 0;
    const settled = Math.abs(landing.value) < 0.005 && Math.abs(landing.velocity) < 0.1;
    if (crossed || settled) springSet(landing, 0);
  };

  const stepTab = (dt: number, at: number) => {
    if (state.liftHoldUntil !== null && at + dt * 1000 >= state.liftHoldUntil) {
      const rise = Math.max(0, (state.liftHoldUntil - at) / 1000);
      stepLift(state.lift, rise, config.lift);
      releaseLift();
      stepLift(state.lift, dt - rise, config.lift);
    } else stepLift(state.lift, dt, config.lift);
    stepSpring(state.x, dt);
    const speed = state.lift.value.value > 0 ? state.x.velocity : 0;
    stepLanding(speed, dt);
    // Once the glass is gone, only the pill's landing remains visible.
    if (state.lift.phase === "resting") {
      state.deform.stretch = state.deform.rate = state.deform.pace = 0;
      return;
    }
    const held = state.touch.phase === "pressed" && at >= state.pressedAt + minLiftMs;
    const tap = state.x.params === config.tap && !held;
    stepDeform(state.deform, speed, tap ? tabTap : tabDrag, dt);
  };

  /** The bar follows the finger outside its edges. */
  const pullBar = () => {
    if (reduced()) return;
    const { finger } = state;
    const point = {
      x: finger.originX + finger.drag,
      y: finger.pointerY ?? layout.bar.y + layout.bar.height / 2,
    };
    if (quiet) {
      // The segmented track stays anchored. Only its lens yields beyond an end.
      pullToward(state.bar.pull, point, layout.bar, springs.follow, stretch.segmentLimit, 0);
    } else {
      pullToward(
        state.bar.pull,
        point,
        layout.bar,
        springs.follow,
        stretch.limit,
        stretch.crossLimit,
      );
    }
  };

  const settle = (index: number, spring: SpringParams) => {
    if (state.touch.phase === "idle") state.touch = { phase: "settling" };
    state.selected = index;
    travel(centre(index), spring);
  };

  // ---------------------------------------------------------------------------------------------
  // Hover: a faint pill on an enabled, unselected segment under the pointer while nothing presses.
  // ---------------------------------------------------------------------------------------------

  const hovered = (): number | null => {
    const index = state.hover.index;
    if (
      !quiet ||
      index === null ||
      touching() ||
      state.lift.value.value > 0.001 ||
      index === state.selected
    )
      return null;
    if (index < 0 || index >= layout.segments.length || layout.disabled?.[index]) return null;
    return index;
  };

  const stepHover = (dt: number) => {
    const { alpha, x } = state.hover;
    const index = hovered();
    if (index !== null) {
      const target = centre(index);
      // A pill fading in appears in place; a shown one slides to the next segment.
      if (reduced() || alpha.value <= 0.001) springSet(x, target);
      else if (x.target !== target) springTo(x, target, lensHover.slide);
    }
    const shown = index === null ? 0 : 1;
    if (reduced()) springSet(alpha, shown);
    else if (alpha.target !== shown) springTo(alpha, shown, lensHover.fade);
    stepSpring(alpha, dt);
    stepSpring(x, dt);
  };

  return {
    get selected() {
      return state.selected;
    },
    get touching() {
      return touching();
    },
    get dragging() {
      return state.touch.phase === "dragging";
    },

    layout(next) {
      layout = next;
      state.selected = clamp(state.selected, 0, Math.max(0, next.segments.length - 1));
      // A resize must not animate the lens across the bar.
      if (!touching() && !state.x.active) springSet(state.x, centre(state.selected));
      else if (!touching())
        springTo(state.x, centre(state.selected), state.x.params ?? springs.tap);
    },

    hover(index) {
      state.hover.index = index;
    },

    press(index, point, now = performance.now()) {
      state.touch = { phase: "pressed", index };
      state.pressedAt = now;
      state.liftHoldUntil = null;
      state.finger = { originX: point.x, drag: 0, pointerY: null };
      const target = centre(index);
      if (state.x.target !== target) travel(target, springs.tap);
      if (reduced()) return;
      springSet(state.hover.alpha, 0);
      liftPress(state.lift, springs.lift);
      if (quiet) return;
      lightPress(state.bar.light);
      springTo(state.bar.grow, 1, config.growRise);
    },

    move(point) {
      const touch = state.touch;
      if (touch.phase !== "pressed" && touch.phase !== "dragging") return;
      state.finger.pointerY = point.y;
      const index = touch.index;
      const displacement = point.x - state.finger.originX;
      const slop = springs.followSlopPx;
      if (touch.phase === "pressed" && Math.abs(displacement) < slop) {
        pullBar();
        return;
      }
      state.touch = { phase: "dragging", index };
      state.finger.drag = displacement;
      travel(clamp(centre(index) + displacement, first(), last()), springs.follow);
      pullBar();
    },

    release(commit, now = performance.now()) {
      const touch = state.touch;
      const dragging = touch.phase === "dragging";
      const pressed = touch.phase === "pressed" || touch.phase === "dragging" ? touch.index : null;
      const before = state.selected;
      state.touch = { phase: "settling" };
      if (!quiet) {
        lightRelease(state.bar.light);
        if (state.bar.grow.target !== 0) springTo(state.bar.grow, 0, config.growFall);
      }
      if (!reduced()) pullRelease(state.bar.pull, config.recoil);
      if (commit && pressed !== null && dragging)
        settle(nearest(centre(pressed) + state.finger.drag), springs.snap);
      else if (commit && pressed !== null && !layout.disabled?.[pressed])
        settle(pressed, springs.tap);
      else travel(centre(state.selected), springs.tap);
      // A quick tap that moved the selection stays glass while the lens glides there.
      const holdUntil = state.selected !== before && !reduced() ? state.pressedAt + minLiftMs : 0;
      if (now < holdUntil) state.liftHoldUntil = holdUntil;
      else if (state.lift.phase !== "resting") releaseLift();
      return state.selected;
    },

    select(index, animate = true) {
      if (touching()) return;
      if (!animate || reduced()) {
        state.selected = index;
        springSet(state.x, centre(index));
        springSet(state.landing, 0);
        return;
      }
      if (index === state.selected && state.x.target === centre(index)) return;
      settle(index, springs.tap);
      releaseLift();
    },

    advance(dt, now) {
      if (reduced()) {
        state.liftHoldUntil = null;
        state.lift.phase = "resting";
        springSet(state.lift.value, 0);
        springSet(state.x, state.x.target);
        springSet(state.landing, 0);
        springSet(state.bar.grow, 0);
        springSet(state.bar.pull.x, 0);
        springSet(state.bar.pull.y, 0);
        state.deform.stretch = state.deform.rate = state.deform.pace = 0;
      }
      if (quiet) {
        if (state.liftHoldUntil !== null && now >= state.liftHoldUntil) releaseLift();
        stepLift(state.lift, dt, springs.lift);
      }
      // Resolve the travel and deformation together at up to 1/120 s per step.
      // A missed frame must not turn a braking impulse into a large shape jump.
      for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / tunedHz) {
        const h = Math.min(left, 1 / tunedHz);
        if (quiet) {
          stepSpring(state.x, h);
          const speed = state.lift.value.value > 0 ? state.x.velocity : 0;
          stepDeform(state.deform, speed, segmentedDeform, h);
        } else stepTab(h, now - left * 1000);
      }
      const lift = clamp(state.lift.value.value, 0, 1);
      if (state.touch.phase === "settling" && !state.x.active) state.touch = { phase: "idle" };
      stepLight(state.bar.light, dt);
      stepHover(dt);

      const stretchAlong = state.deform.stretch * lift;
      const squeeze = quiet ? segmentedSquashAcross : tabSquashAcross;
      const x = state.x.value;
      const face = faceAt(x);
      const width = face.width + 2 * outsetAlong * face.height * lift;
      const height = face.height * (1 + 2 * outsetAcross * lift);
      // Crossfade early in the lift. The outgoing pill shares the lens centre and
      // its expanding contour, so there is no second, smaller outline inside it.
      const lensAlpha = clamp((lift - (quiet ? 0 : 0.1)) / 0.32, 0, 1);
      const pillAlpha = clamp(1 - lift / 0.55, 0, 1);

      stepSpring(state.bar.grow, dt);
      const growX = 1 + (config.pressWidth - 1) * state.bar.grow.value;
      const growY = 1 + (config.pressHeight - 1) * state.bar.grow.value;
      stepPull(state.bar.pull, dt);
      const bar = layout.bar;
      const shown = quiet
        ? {
            x: bar.x + bar.width / 2,
            y: bar.y + bar.height / 2,
            width: bar.width,
            height: bar.height,
          }
        : stretchedBox(bar, state.bar.pull, growX, growY, stretch.drift);
      const barCx = bar.x + bar.width / 2;
      const barCy = bar.y + bar.height / 2;

      const sx = shown.width / Math.max(bar.width, 1e-6);
      const sy = shown.height / Math.max(bar.height, 1e-6);
      // Use the same mapping as the label texture, even while the bar is
      // rebounding. Only the extra pull beyond press growth strains the lens.
      const edge = quiet ? state.bar.pull.x.value : 0;
      const { maxOffset, compress } = config.landing;
      const limit = Math.min(maxOffset, face.width * 0.1, face.height * 0.16);
      const offset = clamp(state.landing.value, -limit, limit) * (1 - lift);
      const squash = Math.abs(offset);
      const selection = fromBox({
        x: shown.x + (x - barCx + offset) * sx + edge / 2,
        y: shown.y + (face.y - barCy) * sy,
        width: (width * (1 + stretchAlong) - squash * compress) * (sx / growX) + Math.abs(edge),
        height: (height * (1 - squeeze * stretchAlong) + squash) * (sy / growY),
      });
      const hoverX = state.hover.x.value;
      const hoverFace = faceAt(hoverX);
      const hoverAlpha = clamp(state.hover.alpha.value, 0, 1);
      const hoverBox: Box = {
        x: shown.x + (hoverX - barCx) * sx,
        y: shown.y + (hoverFace.y - barCy) * sy,
        width: hoverFace.width * sx,
        height: hoverFace.height * sy,
      };

      const moving =
        pullMoving(state.bar.pull) ||
        state.bar.grow.active ||
        liftMoving(state.lift) ||
        state.x.active ||
        state.landing.active ||
        lightMoving(state.bar.light) ||
        deformMoving(state.deform) ||
        state.liftHoldUntil !== null ||
        state.hover.alpha.active ||
        state.hover.x.active;

      return {
        bar: fromBox(shown),
        barLight: state.bar.light.value,
        pill: selection,
        pillAlpha,
        lens: selection,
        lensAlpha,
        lift,
        magnify: 1 + (magnify - 1) * lift,
        hoverPill: hoverAlpha > 0.001 ? fromBox(hoverBox) : null,
        hoverAlpha,
        selected: state.selected,
        moving,
      };
    },
  };
}

/**
 * The shapes of one lens frame: the bar's body, the pill and the lens. A `segment` radius of
 * null makes the pill concentric with the bar: the bar's radius less the pill's inset from it.
 */
export function lensShapes(
  frame: LensFrame,
  radius: {
    bar: RadiusSpec;
    segment: RadiusSpec | null;
    restBar: Rect;
    selectionColor?: Rgba;
    tabBar?: boolean;
  },
): Shape[] {
  // Numeric corners scale with the bar's growth so its shape is kept; capsules stay capsules.
  const barRadii =
    radius.bar === "capsule"
      ? resolveRadii("capsule", frame.bar)
      : scaleRadii(
          resolveRadii(radius.bar, radius.restBar),
          Math.min(
            frame.bar.width / Math.max(radius.restBar.width, 1e-6),
            frame.bar.height / Math.max(radius.restBar.height, 1e-6),
          ),
        );
  const shapes: Shape[] = [
    shape("body", frame.bar, barRadii, {
      // The lifted tab catches light at the rim without whitening the whole track.
      light: radius.tabBar ? 0 : frame.barLight,
      selectionColor: radius.selectionColor,
    }),
  ];
  // Under the selected pill, which covers it where they meet.
  if (frame.hoverPill && frame.hoverAlpha > 0.001)
    shapes.push(
      shape(
        "pill",
        frame.hoverPill,
        pillRadii(frame.bar, frame.hoverPill, barRadii, radius.segment),
        { alpha: frame.hoverAlpha * lensHover.ink },
      ),
    );
  if (frame.pillAlpha > 0.001)
    shapes.push(
      shape("pill", frame.pill, pillRadii(frame.bar, frame.pill, barRadii, radius.segment), {
        alpha: frame.pillAlpha,
      }),
    );
  if (frame.lensAlpha > 0.001)
    shapes.push(
      shape("lens", frame.lens, resolveRadii("capsule", frame.lens), {
        alpha: frame.lensAlpha,
        lift: frame.lift,
        magnify: frame.magnify,
        selectionLens: radius.tabBar ? "tab" : "segment",
      }),
    );
  return shapes;
}

/** A pill's corners: as given, or the bar's less the pill's inset (concentric). */
function pillRadii(bar: Rect, pill: Rect, barRadii: Radii, segment: RadiusSpec | null): Radii {
  if (segment !== null) return resolveRadii(segment, pill);
  const inset = Math.max(0, Math.min(pill.y - bar.y, bar.y + bar.height - pill.y - pill.height));
  const half = Math.min(pill.width, pill.height) / 2;
  return [
    Math.min(half, Math.max(0, barRadii[0] - inset)),
    Math.min(half, Math.max(0, barRadii[1] - inset)),
    Math.min(half, Math.max(0, barRadii[2] - inset)),
    Math.min(half, Math.max(0, barRadii[3] - inset)),
  ];
}

/**
 * The room a lens needs around its bar: the height of the lens the surface's shadow ring is
 * sized for, and how far the lens can reach past the bar's edges at its largest.
 */
export function lensRoom(
  layout: LensLayout,
  profile: LensProfile,
): { lensHeight: number; overhang: number } {
  const pill = Math.max(0, ...layout.segments.map((s) => s.height));
  const bar = layout.bar;
  const floating = profile === "tabBar";
  const { outsetAcross, outsetAlong } = floating ? config : segmentedLens;
  const deformation = floating ? tabDrag : segmentedDeform;
  const squashAcross = floating ? tabSquashAcross : segmentedSquashAcross;
  const lens = pill * (1 + 2 * outsetAcross);
  const tallest = lens * (1 - squashAcross * deformation.narrowest);
  let past = 0;
  for (const seg of [layout.segments[0], layout.segments[layout.segments.length - 1]]) {
    if (!seg) continue;
    const half = ((seg.width + 2 * outsetAlong * seg.height) * (1 + deformation.widest)) / 2;
    const centre = seg.x + seg.width / 2;
    past = Math.max(past, half - Math.min(centre - bar.x, bar.x + bar.width - centre));
  }
  if (floating) {
    past += (bar.width * (config.pressWidth - 1)) / 2 + stretch.limit * (stretch.drift + 0.5);
    past = Math.max(past, (tallest - bar.height) / 2 + stretch.crossLimit);
  } else past += stretch.segmentLimit;
  return {
    lensHeight: Math.ceil(lens),
    overhang: Math.ceil(Math.max(0, (tallest - bar.height) / 2, past) + 3),
  };
}
