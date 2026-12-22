import { useCallback, useRef, type RefObject } from "react";
import type { Rect, Shape } from "../protocol";
import type { GlassSurfaceHandle } from "../scene/scene";
import { calloutShapes, tipRect } from "./callout";
import { glideStyle, useGlassScene, useIsomorphicLayoutEffect } from "./hooks";
import { createGlassFollower, holdControls, type PanelGeometry } from "./panel-morph";
import { useGlassTransition } from "./transition";

type ElementRef = RefObject<HTMLElement | null>;

/** A standard popover grows from this share of its size, about its trigger. */
const SEED = 0.16;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const grownBy = (v: number, from: number) => Math.max(0.01, from + (1 - from) * v);

/** `rect` with everything `scale` times as far from `origin`. */
const scaled = (rect: Rect, origin: { x: number; y: number }, scale: number): Rect => ({
  x: origin.x + (rect.x - origin.x) * scale,
  y: origin.y + (rect.y - origin.y) * scale,
  width: rect.width * scale,
  height: rect.height * scale,
});

/** The popover's glass at `v` of its way open. */
export function growingCallout(
  v: number,
  { panel, button }: PanelGeometry,
  radius: number,
  arrow: boolean,
): Shape[] {
  const scale = grownBy(v, SEED);
  const origin = { x: button.x + button.width / 2, y: button.y + button.height / 2 };
  const corner = Math.min(radius, panel.width / 2, panel.height / 2);
  const tip = arrow ? tipRect(panel, radius, button) : null;
  return calloutShapes(panel, [corner, corner, corner, corner], tip).map((shape) => ({
    ...shape,
    rect: scaled(shape.rect, origin, scale),
    radii: shape.radii.map((r) => r * scale) as unknown as Shape["radii"],
    merge: shape.merge * scale,
    alpha: clamp01(v * 2),
  }));
}

/** Late enough that the glass is nearly there: the content does not move with it. */
const contentAlpha = (v: number) => {
  const t = clamp01((v - 0.55) / 0.4);
  return t * t * (3 - 2 * t);
};

/**
 * Standard popovers scale as a unit. On iOS, where the page paints at half the glass's rate, only
 * the glass does, drawn live; the content fades in where it is laid out, clipped to the glass.
 * Only the CSS fallback scales a replacement.
 */
export function usePanelTransition({
  enabled,
  open,
  panel,
  mask,
  inner,
  trigger,
  geometry,
  surface,
  held,
  radius,
  arrow,
  replace,
  onClosed,
}: {
  enabled: boolean;
  open: boolean;
  panel: ElementRef;
  mask: ElementRef;
  inner: ElementRef;
  trigger: ElementRef;
  geometry: RefObject<PanelGeometry | null>;
  surface: GlassSurfaceHandle | null;
  held: RefObject<Shape[] | null>;
  radius: number;
  arrow: boolean;
  replace: boolean;
  onClosed: () => void;
}) {
  const scene = useGlassScene();
  const live = enabled && !replace && !!scene?.controllers && !scene.error;
  const release = useRef<(() => void) | null>(null);
  const follower = useRef<ReturnType<typeof createGlassFollower<number>> | null>(null);
  useIsomorphicLayoutEffect(() => {
    const source = trigger.current;
    if (!source || !enabled || !replace) return;
    source.setAttribute("data-lg-popover-source", "");
    return () => {
      source.removeAttribute("data-lg-hidden");
      source.removeAttribute("data-lg-popover-source");
      source.style.removeProperty("--_lg-source-opacity");
      scene?.requestFrame();
    };
  }, [enabled, replace, trigger, scene]);

  /** Hand the glass back to the callout, at rest, and stop clipping the content. */
  const rest = useCallback(() => {
    follower.current = null;
    const at = geometry.current;
    const drawn = held.current;
    held.current = null;
    if (drawn && surface?.element.isConnected) {
      surface.setShapes(at && arrow ? growingCallout(1, at, radius, true) : [], "callout");
    }
    release.current?.();
    release.current = null;
    if (mask.current) mask.current.style.clipPath = mask.current.style.opacity = "";
  }, [surface, geometry, held, mask, radius, arrow]);
  const restNow = useRef(rest);
  useIsomorphicLayoutEffect(() => {
    restNow.current = rest;
  });
  useIsomorphicLayoutEffect(() => {
    if (live) return () => restNow.current();
  }, [live]);

  const drawLive = (v: number) => {
    const at = geometry.current;
    const clip = mask.current;
    if (!at || !clip) return;
    if (open && v === 1) {
      rest();
      return;
    }
    let shown: number | undefined = v;
    if (scene && surface) {
      release.current ??= holdControls(scene, surface.element);
      held.current = growingCallout(v, at, radius, arrow);
      surface.setShapes(held.current, "callout");
      // Growing, the content waits for the glass it lies on. Shrinking, it must not outlast it.
      if (open) {
        const following = (follower.current ??= createGlassFollower<number>());
        shown = following.push(scene, surface, v);
        // Seed the content before the first paint.
        if (!following.visible) shown = v;
      } else follower.current = null;
    }
    if (shown === undefined) return;
    const scale = grownBy(shown, SEED);
    const body = growingCallout(shown, at, radius, false)[0]!.rect;
    const { width, height } = at.panel;
    clip.style.opacity = String(contentAlpha(shown));
    clip.style.clipPath =
      open && shown >= 0.998
        ? ""
        : `inset(${body.y}px ${width - body.x - body.width}px ${height - body.y - body.height}px ${body.x}px round ${radius * scale}px)`;
  };

  useGlassTransition(
    open,
    false,
    (v) => {
      const node = panel.current;
      if (!node) return;
      if (live) {
        drawLive(v);
        return;
      }
      const at = geometry.current;
      let transform = `scale(${grownBy(v, SEED)})`;
      if (replace && at) {
        const { button, panel: box } = at;
        const sx = grownBy(v, button.width / (box.width || 1));
        const sy = grownBy(v, button.height / (box.height || 1));
        transform = `translate(${button.x * (1 - v)}px,${button.y * (1 - v)}px) scale(${sx},${sy})`;
      }
      const opacity = clamp01(v * (replace ? 5 : 2));
      if (inner.current)
        glideStyle(scene, inner.current, { opacity: String(clamp01((v - 0.3) * 2)) });
      glideStyle(scene, node, { transform: v === 1 ? "" : transform, opacity: String(opacity) });
      const source = trigger.current;
      if (replace && source) {
        const hide = opacity === 1;
        if (source.hasAttribute("data-lg-hidden") !== hide)
          source.toggleAttribute("data-lg-hidden", hide);
        const sourceOpacity = String(1 - opacity);
        if (source.style.getPropertyValue("--_lg-source-opacity") !== sourceOpacity)
          source.style.setProperty("--_lg-source-opacity", sourceOpacity);
      }
    },
    {
      enabled,
      movesLayout: !live,
      openResponse: replace ? 0.36 : 0.38,
      openDamping: replace ? 0.74 : 0.82,
      onRest: () => {
        if (!open) onClosed();
      },
    },
  );
}
