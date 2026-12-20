import {
  contentBlur,
  morphFrame,
  retarget,
  setFilter,
  stepMorph,
  type Morph,
} from "../motion/menu";
import type { Rect, Rgba } from "../protocol";
import type { GlassScene, GlassSurfaceHandle } from "../scene/scene";
import { pressBodies, prefersReducedMotion, runMotion } from "./hooks";

export type PanelGeometry = Pick<Parameters<typeof morphFrame>[1], "panel" | "button" | "side">;

/** Matches `GlassSelectTrigger`'s default invalid tint so the morphing trigger stays red-tinted. */
const INVALID_SELECT_TINT: Rgba = [1, 59 / 255, 48 / 255, 0.1];

export function menuBody(
  rect: Rect,
  radius: number,
  merge: number,
  alpha = 1,
  tint: Rgba | null = null,
) {
  const corner = Math.min(radius, rect.width / 2, rect.height / 2);
  return {
    role: "body" as const,
    rect,
    radii: [corner, corner, corner, corner] as const,
    lift: 0,
    magnify: 1,
    alpha,
    merge,
    tint,
    light: 0,
  };
}

export function resetTrigger(trigger: HTMLElement) {
  trigger.removeAttribute("data-lg-hidden");
  trigger.style.removeProperty("--lg-menu-icon");
  trigger.style.removeProperty("--lg-menu-icon-transform");
}

export function syncFaceProxy(host: HTMLElement | null, button: Rect, trigger: HTMLElement) {
  if (!host) return;
  const cs = getComputedStyle(trigger);
  host.style.left = `${button.x}px`;
  host.style.top = `${button.y}px`;
  // The portal no longer inherits the trigger's layout constraints (e.g. a
  // narrow select inside a popover). Its measured border box is authoritative.
  host.style.minWidth = host.style.minHeight = "0";
  host.style.width = `${button.width}px`;
  host.style.height = `${button.height}px`;
  host.style.padding = cs.padding;
  host.style.borderRadius = cs.borderRadius;
  host.style.color = cs.color;
  host.style.font = cs.font;
  host.style.letterSpacing = cs.letterSpacing;
  host.style.justifyContent = cs.justifyContent;
  host.style.gap = cs.gap;
  host.style.textAlign = cs.textAlign;
  for (const attr of ["data-lg-select-trigger", "data-placeholder", "data-invalid"]) {
    if (trigger.hasAttribute(attr)) host.setAttribute(attr, "");
    else host.removeAttribute(attr);
  }
  const sizeAttr = trigger.getAttribute("data-size");
  if (sizeAttr !== null) host.setAttribute("data-size", sizeAttr);
  else host.removeAttribute("data-size");
}

/** A single clock for the merging glass bodies, the trigger face and the clipped content. */
export function animatePanelMorph({
  state,
  opening,
  geometry,
  trigger,
  mask,
  inner,
  proxy,
  scene,
  surface,
  radius,
  replace,
  listbox = false,
  popupTint,
  immediate = false,
  onClosed,
}: {
  state: Morph;
  opening: boolean;
  geometry: React.RefObject<PanelGeometry | null>;
  trigger: HTMLElement;
  mask: HTMLElement;
  inner: HTMLElement;
  proxy: React.RefObject<HTMLElement | null>;
  scene: GlassScene | null;
  surface: GlassSurfaceHandle | null;
  radius: number;
  replace: boolean;
  listbox?: boolean;
  popupTint?: React.RefObject<string | null | undefined>;
  immediate?: boolean;
  onClosed: () => void;
}) {
  const instant = immediate || prefersReducedMotion() || !!scene?.error;
  retarget(state, opening, instant);
  const glass = replace && trigger.hasAttribute("data-lg-button");
  const start = geometry.current;
  if (!start) return;
  if (surface && glass) {
    const b = start.button;
    const p = start.panel;
    const pull = pressBodies.get(trigger);
    const reach = pull
      ? Math.max(-pull.x, -pull.y, pull.x + pull.width - b.width, pull.y + pull.height - b.height)
      : 0;
    // Allocate once. Resizing the worker's canvas partway through the melt drops a frame.
    surface.update({
      overhang: Math.ceil(
        Math.max(0, -b.x, -b.y, b.x + b.width - p.width, b.y + b.height - p.height) +
          Math.min(b.width, b.height) * 0.43 +
          Math.max(8, reach),
      ),
    });
    trigger.setAttribute("data-lg-hidden", "");
  }
  if (glass) syncFaceProxy(proxy.current, start.button, trigger);
  const apply = () => {
    const at = geometry.current;
    if (!at) return;
    const view = morphFrame(state, {
      ...at,
      pressed: glass ? pressBodies.get(trigger) : undefined,
      seedless: !glass,
      listbox,
      radius,
    });
    const p = view.panel;
    const buttonTint =
      !popupTint?.current && trigger.hasAttribute("data-invalid") ? INVALID_SELECT_TINT : null;
    const shapes = [
      menuBody(p, view.corner, view.merge, glass ? 1 : Math.min(1, view.grown / 0.35)),
    ];
    if (glass && view.buttonScale > 0.01)
      shapes.push(menuBody(view.button, Infinity, view.merge, 1, buttonTint));
    surface?.setShapes(shapes, "morph");
    const { width: w, height: h } = at.panel;
    mask.style.clipPath =
      view.grown >= 0.998 && opening
        ? ""
        : `inset(${p.y}px ${w - p.x - p.width}px ${h - p.y - p.height}px ${p.x}px round ${view.corner}px)`;
    const still =
      Math.abs(view.contentScale - 1) < 0.0005 &&
      Math.abs(view.shift.x) < 0.05 &&
      Math.abs(view.shift.y) < 0.05;
    inner.style.transformOrigin = still ? "" : view.anchorRest;
    inner.style.transform = still
      ? ""
      : `translate3d(${view.shift.x}px,${view.shift.y}px,0) scale(${view.contentScale})`;
    inner.style.opacity = view.contentAlpha >= 0.999 ? "" : String(view.contentAlpha);
    setFilter(inner, opening ? contentBlur(view.blur, view.contentAlpha) : "");
    if (!replace) return;
    const iconTransform =
      glass && view.buttonScale > 0.01
        ? `translate3d(${view.tx}px,${view.ty}px,0) scale(${view.buttonScale},${view.buttonScaleY})`
        : "";
    const iconOpacity = view.iconAlpha < 0.01 ? "0" : String(view.iconAlpha);
    const host = proxy.current;
    if (host && glass) {
      host.style.opacity = view.buttonScale > 0.01 ? iconOpacity : "0";
      host.style.transform = iconTransform || "scale(0)";
      // Dissolve the invalid ring before the droplet neck forms, and restore it once absorbed.
      if (host.hasAttribute("data-invalid")) {
        const ring = Math.max(0, Math.min(1, 1 - view.grown / 0.14));
        host.style.setProperty("--_lg-ring", ring < 0.01 ? "0" : String(ring));
      }
      // While the face is proxied inside the ignored host, the trigger's own face is hidden:
      // writing CSS vars onto the trigger would wake the scene's MutationObserver every frame.
      if (trigger.hasAttribute("data-lg-face-proxied")) return;
    }
    if (iconTransform) trigger.style.setProperty("--lg-menu-icon-transform", iconTransform);
    trigger.style.setProperty("--lg-menu-icon", iconOpacity);
  };
  const finish = () => {
    if (opening) {
      surface?.setShapes([], "morph");
      return;
    }
    resetTrigger(trigger);
    onClosed();
  };
  apply();
  if (instant) {
    finish();
    return;
  }
  let last = performance.now();
  const tick = (now: number) => {
    const dt = Math.max(0, (now - last) / 1000);
    last = Math.max(now, last);
    const moving = stepMorph(state, dt);
    apply();
    if (
      !moving ||
      (!opening &&
        state.open.value <= 0.006 &&
        (!glass || Math.abs(1 - state.trigger.value) < 0.012))
    ) {
      finish();
      return false;
    }
    return true;
  };
  // Update both the DOM and the two glass bodies on the renderer's clock.
  // A popover can contain live glass controls that follow its content transform.
  return runMotion(scene, tick, !mask.hasAttribute("data-lg-ignore"));
}
