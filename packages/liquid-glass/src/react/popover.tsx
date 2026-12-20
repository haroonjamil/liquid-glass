import { useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createSpring, springSet, springTo, stepSpring } from "../core/spring";
import { createMorph, type Morph } from "../motion/menu";
import { animatePanelMorph, resetTrigger, type PanelGeometry } from "./panel-morph";
import { useCalloutSurface, type GlassCalloutProps } from "./callout";
import {
  GlassDialog,
  GlassDialogTrigger,
  GlassDialogClose,
  GlassDialogTitle,
  focusablesIn,
  useDialog,
} from "./dialog";
import {
  GroupContext,
  PopoverPortals,
  prefersReducedMotion,
  runMotion,
  SceneContext,
  SurfaceContext,
  useIsomorphicLayoutEffect,
  useMergedRef,
} from "./hooks";
import { placePanel } from "./menu";
import { useGlassTransition } from "./transition";

export const GlassPopover = GlassDialog;
export const GlassPopoverTrigger = GlassDialogTrigger;
export const GlassPopoverClose = GlassDialogClose;
export const GlassPopoverTitle = GlassDialogTitle;
export type {
  GlassDialogProps as GlassPopoverProps,
  GlassDialogTriggerProps as GlassPopoverTriggerProps,
  GlassDialogCloseProps as GlassPopoverCloseProps,
  GlassDialogTitleProps as GlassPopoverTitleProps,
} from "./dialog";

export interface GlassPopoverPopupProps extends Omit<GlassCalloutProps, "pointAt" | "role"> {
  /** Corner radius in pixels. Default: 24. */
  radius?: number;
  /** Preferred side. Auto uses the roomier vertical side. Default: "auto". */
  side?: "auto" | "top" | "bottom" | "left" | "right";
  /** Alignment along the trigger. Default: "center". */
  align?: "start" | "center" | "end";
  /** Gap between the trigger and the body of the popover, in pixels. */
  offset?: number;
  /** Grow over the trigger and hide it until dismissal. Default: false. */
  replaceTrigger?: boolean;
  /** Show a glass tip pointing to the trigger. Default: true. */
  arrow?: boolean;
  /** Panel width in pixels. Default: 300. */
  width?: number;
  /** Limit the scrollable content height in pixels. */
  maxHeight?: number;
  /** Portal destination. Defaults to the scene root or document body. */
  container?: HTMLElement | null;
  /** Focus the first available control on open. Default: true. */
  autoFocus?: boolean;
}

export function GlassPopoverPopup({ container, ...props }: GlassPopoverPopupProps) {
  const scene = useContext(SceneContext);
  const target =
    container ?? scene?.root ?? (typeof document === "undefined" ? null : document.body);
  return target
    ? createPortal(
        <GroupContext value={null}>
          <Panel {...props} />
        </GroupContext>,
        target,
      )
    : null;
}

function Panel({
  side = "auto",
  align = "center",
  offset,
  arrow = true,
  replaceTrigger = false,
  radius = 24,
  material,
  tint,
  appearance,
  adaptive,
  width = 300,
  maxHeight = Infinity,
  autoFocus = true,
  ref,
  style,
  children,
  onPointerDownCapture,
  onFocusCapture,
  onKeyDown,
  ...props
}: GlassPopoverPopupProps) {
  const dialog = useDialog("GlassPopoverPopup");
  const scene = useContext(SceneContext)?.scene ?? null;
  const { open, trigger, dismissible, setOpen } = dialog;
  const [shown, setShown] = useState(open);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const clip = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const morphing = replaceTrigger && !!scene && !scene.error;
  const geometry = useRef<PanelGeometry | null>(null);
  const morph = useRef<Morph | null>(null);
  const proxy = useRef<HTMLDivElement>(null);
  const faceRef = useMergedRef(proxy, dialog.setFaceHost);
  const { merged, surface } = useCalloutSurface({
    pointAt: arrow && !replaceTrigger ? anchor : null,
    radius,
    material,
    tint,
    appearance,
    adaptive,
    ref: useMergedRef(panel, ref),
  });
  const origin = useRef({ x: 0.16, y: 0.16, dx: 0, dy: 0 });
  const [portals] = useState(() => new Set<HTMLElement>());
  const [position] = useState(() => ({ x: createSpring(), y: createSpring() }));
  const inside = useRef(new WeakSet<Event>());
  const wasOpen = useRef(false);
  if (open && !shown) setShown(true);

  useIsomorphicLayoutEffect(() => {
    if (!shown) return;
    const source = trigger.current,
      node = panel.current,
      content = inner.current;
    const body = content?.firstElementChild;
    if (!source || !node || !content || !(body instanceof HTMLElement)) return;
    setAnchor(source);
    if (replaceTrigger) {
      source.setAttribute("data-lg-hidden", "");
      source.setAttribute("data-lg-popover-source", "");
    }
    const { x, y } = position;
    let lastX = x.value,
      lastY = y.value;
    const paint = () => {
      const dx = x.value - lastX;
      const dy = y.value - lastY;
      if (!dx && !dy && node.style.left !== "") return;
      lastX = x.value;
      lastY = y.value;
      node.style.left = x.value + "px";
      node.style.top = y.value + "px";
      // Move the entire returning menu, including its glass and proxied face.
      // Re-placing it would jump to the newly selected row during dismissal.
      for (const portal of portals) {
        portal.style.left = parseFloat(portal.style.left) + dx + "px";
        portal.style.top = parseFloat(portal.style.top) + dy + "px";
      }
    };
    let initial = true;
    const layout = () => {
      const r = source.getBoundingClientRect();
      if (r.bottom < 0 || r.right < 0 || r.top > window.innerHeight || r.left > window.innerWidth) {
        node.style.visibility = "hidden";
        return;
      }
      node.style.visibility = "";
      const vh = document.documentElement.clientHeight || window.innerHeight;
      const preferred = side === "auto" ? (r.top > vh - r.bottom ? "top" : "bottom") : side;
      const rtl = getComputedStyle(node).direction === "rtl";
      const logical =
        rtl && (preferred === "top" || preferred === "bottom") && align !== "center"
          ? align === "start"
            ? "end"
            : "start"
          : align;
      const gap = offset ?? (replaceTrigger ? 0 : arrow ? 12 : 6);
      // Glass canvases and gesture pads overhang their controls. Their painted
      // bounds change while menus open and must never reposition a top popover.
      const natural = Math.min(maxHeight, body.offsetHeight);
      const size = { width: node.offsetWidth, height: natural };
      const mode = replaceTrigger ? "over" : "beside";
      let next = placePanel(r, size, preferred, logical, gap, 0, mode);
      if (!replaceTrigger && (next.side === "left" || next.side === "right")) {
        const room = (next.side === "left" ? r.left : window.innerWidth - r.right) - gap - 8;
        if (room < size.width) next = placePanel(r, size, "bottom", logical, gap, 0, mode);
      }
      if (!replaceTrigger && (next.side === "top" || next.side === "bottom")) {
        const room = (next.side === "top" ? r.top : vh - r.bottom) - gap - 8;
        if (room < natural)
          next = placePanel(
            r,
            { ...size, height: Math.max(0, room) },
            next.side,
            logical,
            gap,
            0,
            mode,
          );
      }
      const left = Math.round(next.left);
      const top = Math.round(next.top);
      const ax = r.left + r.width / 2 - left;
      const ay = r.top + r.height / 2 - top;
      const sx = r.width / (size.width || 1);
      const sy = r.height / (next.maxHeight || 1);
      origin.current = replaceTrigger
        ? { x: sx, y: sy, dx: (ax - size.width / 2) * sx, dy: (ay - next.maxHeight / 2) * sy }
        : { x: 0.16, y: 0.16, dx: 0, dy: 0 };
      geometry.current = {
        panel: { x: 0, y: 0, width: size.width, height: next.maxHeight },
        button: { x: r.left - left, y: r.top - top, width: r.width, height: r.height },
        side: next.side,
      };
      node.style.transformOrigin = `${ax}px ${ay}px`;
      // Spring between explicit placements, but follow scrolling and resizing
      // directly. Keep the current velocity if another choice interrupts a move.
      const animate = initial && node.style.left !== "" && !prefersReducedMotion();
      for (const [axis, target] of [
        [x, left],
        [y, top],
      ] as const) {
        if (animate) {
          if (axis.target !== target) springTo(axis, target, { dampingRatio: 0.9, response: 0.34 });
        } else if (!initial && axis.active) {
          axis.value += target - axis.target;
          axis.target = target;
        } else springSet(axis, target);
      }
      initial = false;
      paint();
      if (node.dataset.side !== next.side) node.dataset.side = next.side;
      content.style.maxHeight = next.maxHeight + "px";
    };
    layout();
    let last = performance.now();
    const stopMotion =
      x.active || y.active
        ? runMotion(
            scene,
            (now) => {
              const dt = Math.max(0, now - last) / 1000;
              last = Math.max(last, now);
              stepSpring(x, dt);
              stepSpring(y, dt);
              paint();
              return x.active || y.active;
            },
            true,
          )
        : undefined;
    // Track movement caused by layout or animation even when the trigger keeps its size.
    const stop = scene?.animate(
      () => {
        if (scene.layoutChanged) layout();
        return false;
      },
      { movesLayout: false },
    );
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(layout);
    observer?.observe(source);
    observer?.observe(node);
    observer?.observe(body);
    window.addEventListener("scroll", layout, true);
    window.addEventListener("resize", layout);
    return () => {
      stopMotion?.();
      stop?.();
      observer?.disconnect();
      window.removeEventListener("scroll", layout, true);
      window.removeEventListener("resize", layout);
      if (replaceTrigger) {
        resetTrigger(source);
        source.removeAttribute("data-lg-popover-source");
        source.style.removeProperty("--_lg-source-opacity");
      }
    };
  }, [
    scene,
    shown,
    trigger,
    align,
    side,
    offset,
    arrow,
    replaceTrigger,
    maxHeight,
    width,
    position,
    portals,
  ]);

  useIsomorphicLayoutEffect(() => {
    const node = panel.current;
    const mask = clip.current;
    const scroll = inner.current;
    const source = trigger.current;
    if (!shown || !node || !mask || !scroll || !source) return;
    if (!morphing) {
      if (morph.current) {
        surface?.setShapes([], "morph");
        morph.current = null;
        mask.style.clipPath = "";
        scroll.style.transform = "";
        scroll.style.transformOrigin = "";
        scroll.style.filter = "";
      }
      return;
    }
    // Changing the mode on an already visible popover should only reposition it.
    const immediate = open && wasOpen.current && !morph.current;
    node.style.transform = "";
    node.style.opacity = "";
    return animatePanelMorph({
      state: (morph.current ??= createMorph()),
      opening: open,
      geometry,
      trigger: source,
      mask,
      inner: scroll,
      proxy,
      scene,
      surface,
      radius,
      replace: true,
      immediate,
      onClosed() {
        morph.current = null;
        setShown(false);
      },
    });
  }, [open, shown, trigger, morphing, scene, surface, radius]);

  useGlassTransition(
    open,
    false,
    (v) => {
      const node = panel.current;
      if (!node) return;
      const scale = (start: number) => Math.max(0.01, start + (1 - start) * v);
      node.style.transform =
        v === 1
          ? ""
          : `translate(${origin.current.dx * (1 - v)}px,${origin.current.dy * (1 - v)}px) scale(${scale(origin.current.x)},${scale(origin.current.y)})`;
      if (inner.current)
        inner.current.style.opacity = String(Math.max(0, Math.min(1, (v - 0.3) * 2)));
      const alpha = Math.min(1, Math.max(0, v * (replaceTrigger ? 5 : 2)));
      node.style.opacity = String(alpha);
      // Hand the glass back before the spring's invisible settling tail.
      const source = trigger.current;
      if (replaceTrigger && source) {
        source.toggleAttribute("data-lg-hidden", alpha === 1);
        source.style.setProperty("--_lg-source-opacity", String(1 - alpha));
      }
    },
    {
      enabled: !morphing,
      onRest: () => {
        if (!open) setShown(false);
      },
    },
  );

  useIsomorphicLayoutEffect(() => {
    const node = panel.current;
    if (open && !wasOpen.current && autoFocus && node)
      (focusablesIn(node)[0] ?? node).focus({ preventScroll: true });
    if (
      !open &&
      wasOpen.current &&
      (node?.contains(document.activeElement) || document.activeElement === document.body)
    ) {
      trigger.current?.focus({ preventScroll: true });
    }
    wasOpen.current = open;
  }, [open, autoFocus, trigger]);

  useEffect(() => {
    if (!open || !dismissible) return;
    // React capture also reaches nested popups portalled outside this element.
    const outside = (e: Event) => {
      if (
        !(e.target instanceof Node) ||
        inside.current.has(e) ||
        trigger.current?.contains(e.target) ||
        panel.current?.contains(e.target)
      )
        return;
      setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", key);
    };
  }, [open, dismissible, setOpen, trigger]);

  if (!shown) return null;
  return (
    <div
      {...props}
      ref={merged}
      role={dialog.role}
      id={dialog.popupId}
      aria-labelledby={
        props["aria-labelledby"] ??
        (!props["aria-label"] && dialog.hasTitle ? dialog.titleId : undefined)
      }
      tabIndex={-1}
      inert={!open}
      data-lg-popover=""
      style={{ position: "fixed", zIndex: 46, width, borderRadius: radius, ...style }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        // Consume Escape in the innermost open panel before an ancestor dialog.
        if (open && dismissible && e.key === "Escape" && !e.defaultPrevented) {
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
        }
      }}
      onPointerDownCapture={(e) => {
        inside.current.add(e.nativeEvent);
        onPointerDownCapture?.(e);
      }}
      onFocusCapture={(e) => {
        inside.current.add(e.nativeEvent);
        onFocusCapture?.(e);
      }}
    >
      <SurfaceContext value={surface}>
        {morphing && (
          <div ref={faceRef} data-lg-menu-face-proxy="" data-lg-ignore="" aria-hidden="true" />
        )}
        <PopoverPortals value={portals}>
          {/* Clip the moving scroller, so the content spring cannot grow its scroll range. */}
          <div data-lg-popover-clip="" ref={clip}>
            <div data-lg-popover-scroll="" ref={inner}>
              <div data-lg-popover-content="">{children}</div>
            </div>
          </div>
        </PopoverPortals>
      </SurfaceContext>
    </div>
  );
}
