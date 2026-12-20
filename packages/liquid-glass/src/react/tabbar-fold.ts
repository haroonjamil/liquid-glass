import { useRef, useState, type RefObject } from "react";
import { createSpring, springSet, springTo, stepSpring } from "../core/spring";
import type { GlassScene } from "../scene/scene";
import type { Radii, Rect, Shape } from "../protocol";
import {
  prefersReducedMotion,
  useGlassEngine,
  useGlassScene,
  useIsomorphicLayoutEffect,
} from "./hooks";

/**
 * Reshapes a bar's glass for this frame. `slots` are the resting pills of the bar's tabs, in the
 * px of `bar`, as the shapes are.
 */
export type BarFold = (
  shapes: Shape[],
  bar: Rect,
  slots: readonly Rect[],
  now: number,
  dt: number,
) => { shapes: Shape[]; moving: boolean };

/** The compact bar's box along the expanded one, px. */
interface CompactBox {
  readonly x: number;
  readonly width: number;
}

/** Close enough to rest to hand over to the resting layout: under half a px of travel. */
const REST = { progress: 0.002, speed: 0.03 };
/** Stop waiting for a frame that the renderer never reports. */
const LOST_FRAME_MS = 250;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The bar's shapes at `progress` from expanded (0) to compact (1). */
export function foldShapes(
  shapes: readonly Shape[],
  bar: Rect,
  slots: readonly Rect[],
  anchor: number,
  compact: CompactBox,
  progress: number,
): Shape[] {
  const slot = slots[anchor];
  if (!slot || progress === 0) return [...shapes];
  // The compact pill keeps the end padding of the expanded bar's outer tabs.
  const inset = Math.min(...slots.map((s) => s.x));
  const body = lerp(0, compact.x, progress);
  const shrink = lerp(0, bar.width - compact.width, progress);
  const pill = lerp(slot.x, compact.x + inset, progress);
  const scale = lerp(1, (compact.width - 2 * inset) / slot.width, progress);
  return shapes.map((s) => {
    const rect =
      s.role === "body"
        ? { ...s.rect, x: body + s.rect.x, width: s.rect.width - shrink }
        : { ...s.rect, x: pill + (s.rect.x - slot.x) * scale, width: s.rect.width * scale };
    const half = Math.min(rect.width, rect.height) / 2;
    const [a, b, c, d] = s.radii;
    const radii: Radii = [
      Math.min(a, half),
      Math.min(b, half),
      Math.min(c, half),
      Math.min(d, half),
    ];
    return { ...s, rect, radii };
  });
}

/** Where the compact bar will sit, read by laying it out for a moment. */
function compactBox(bar: HTMLElement, width: number): CompactBox {
  const from = bar.getBoundingClientRect().left;
  const before = bar.style.width;
  bar.style.width = `${width}px`;
  const to = bar.getBoundingClientRect();
  bar.style.width = before;
  return { x: to.left - from, width: to.width };
}

interface Piece {
  readonly icon: HTMLElement | null;
  readonly label: HTMLElement | null;
  readonly centre: number;
  /** How far the active icon drops to the middle as its label goes, px (see the compact styles). */
  readonly drop: number;
  readonly active: boolean;
}

/** Gather the tabs towards the compact bar; only the active one's icon stays. */
function placeTabs(pieces: readonly Piece[], compact: CompactBox, progress: number): void {
  const fade = String(Math.min(1, Math.max(0, 1 - 2 * progress)));
  const dpr = window.devicePixelRatio || 1;
  // On whole device pixels, or the icons blur as they slow down.
  const snap = (value: number) => Math.round(value * dpr) / dpr;
  for (const { icon, label, centre, drop, active } of pieces) {
    const x = snap((compact.x + compact.width / 2 - centre) * progress);
    if (icon) {
      icon.style.transform = active
        ? `translate(${x}px,${snap(drop * progress)}px)`
        : `translate(${x}px,0px) scale(${1 - 0.3 * progress})`;
      if (!active) icon.style.opacity = fade;
    }
    if (label) {
      label.style.transform = `translate(${x}px,0px)`;
      label.style.opacity = fade;
    }
  }
}

function releaseTabs(pieces: readonly Piece[]): void {
  for (const { icon, label } of pieces)
    for (const node of [icon, label])
      if (node) node.style.transform = node.style.opacity = node.style.willChange = "";
}

/**
 * Touch screens only. A phone's picture of the glass trails the page by several frames, more
 * while its canvas changes size, so glass in a box that CSS resizes slides off its own labels.
 */
const canFold = (scene: GlassScene | null): boolean =>
  !!scene &&
  !scene.error &&
  !prefersReducedMotion() &&
  (globalThis.matchMedia?.("(pointer: coarse)").matches ?? false);

/**
 * Folds a tab bar to its active tab and back on touch screens. The bar keeps its expanded box
 * throughout, so the canvas never changes size mid-motion: the glass inside it is reshaped, and
 * the tabs are moved to match the frame that is on screen rather than the one being prepared.
 */
export function useTabBarFold(
  host: RefObject<HTMLElement | null>,
  folded: boolean,
  activeValue: string | undefined,
  compactWidth: number,
): { folding: boolean; fold: RefObject<BarFold | null> } {
  const scene = useGlassScene();
  const engine = useGlassEngine();
  /** The state the bar rests in, null while it moves between the two. */
  const [rest, setRest] = useState<boolean | null>(folded);
  const fold = useRef<BarFold | null>(null);
  const spring = useRef(createSpring(Number(folded)));
  const pieces = useRef<Piece[]>([]);
  /** Progress per posted frame, from the one on screen to the newest. */
  const trail = useRef<{ frame: number; at: number; progress: number }[]>([]);
  const folding = rest !== folded && !!engine && canFold(scene);

  useIsomorphicLayoutEffect(() => {
    const bar = host.current;
    const state = spring.current;
    const target = Number(folded);
    if (!folding || !bar || !scene) {
      fold.current = null;
      trail.current = [];
      releaseTabs(pieces.current);
      pieces.current = [];
      springSet(state, target);
      setRest(folded);
      return;
    }
    setRest(null);
    const compact = compactBox(bar, compactWidth);
    const tabs = [...bar.querySelectorAll<HTMLElement>("[data-lg-tab]")];
    const anchor = Math.max(
      0,
      tabs.findIndex((tab) => tab.dataset.value === activeValue),
    );
    const list = (pieces.current = tabs.map((tab, i) => ({
      icon: tab.querySelector<HTMLElement>("[data-lg-tab-icon]"),
      label: tab.querySelector<HTMLElement>("[data-lg-tab-label]"),
      centre: tab.offsetLeft + tab.offsetWidth / 2,
      drop: (12 + (parseFloat(getComputedStyle(tab).rowGap) || 0)) / 2,
      active: i === anchor,
    })));
    for (const { icon, label } of list)
      for (const node of [icon, label]) if (node) node.style.willChange = "transform,opacity";
    const frames = trail.current;
    if (!frames.length) frames.push({ frame: 0, at: 0, progress: state.value });
    placeTabs(list, compact, frames[0]!.progress);
    springTo(
      state,
      target,
      folded ? { dampingRatio: 0.9, response: 0.38 } : { dampingRatio: 0.82, response: 0.42 },
    );
    let done = false;
    fold.current = (shapes, barRect, slots, now, dt) => {
      stepSpring(state, dt);
      if (Math.abs(state.value - target) < REST.progress && Math.abs(state.velocity) < REST.speed)
        springSet(state, target);
      if (frames.at(-1)!.progress !== state.value)
        frames.push({ frame: scene.frameOf(bar).next, at: now, progress: state.value });
      const moving = state.active || frames.length > 1;
      // The shapes hold here until React lays the bar out at rest.
      if (!moving && !done) {
        done = true;
        setRest(folded);
      }
      return { shapes: foldShapes(shapes, barRect, slots, anchor, compact, state.value), moving };
    };
    scene.requestFrame();
    // On its own frames: the scene may draw fewer than the display shows.
    let follower = requestAnimationFrame(function follow(now) {
      const { shown } = scene.frameOf(bar);
      let moved = false;
      while (frames[1] && (frames[1].frame <= shown || now - frames[1].at > LOST_FRAME_MS)) {
        frames.shift();
        moved = true;
      }
      if (moved) placeTabs(list, compact, frames[0]!.progress);
      follower = requestAnimationFrame(follow);
    });
    return () => cancelAnimationFrame(follower);
    // `activeValue` is read when the motion starts: choosing another tab doesn't restart it.
  }, [folding, folded, scene, host, compactWidth]);

  return { folding, fold };
}
