import { ActionButton, faceTransform } from "./button";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import type { ComponentPropsWithRef, KeyboardEvent, PointerEvent } from "react";
import type { Appearance, MaterialKind, Radii, Rect, Shape } from "../protocol";
import type { RadiusSpec } from "../core/geometry";
import type { PressFrame } from "../motion/press";
import { forecast, lookAhead, type Ahead } from "../scene/ios/forecast";
import { GlassHighlight } from "./highlight";
import { inWindow, toolRuns, type ToolRun } from "./tool-run";
import {
  SurfaceContext,
  chain,
  glideStyle,
  prefersReducedMotion,
  rectIn,
  useGlassEngine,
  useGlassScene,
  useGlassSurface,
  useIsomorphicLayoutEffect,
  useMergedRef,
  useSurfaceMotion,
} from "./hooks";

export interface GlassToolbarProps extends ComponentPropsWithRef<"div"> {
  /**
   * Highlights along the rim that follow the pointer, or the device's tilt where the browser
   * reports it. Default: the scene's.
   */
  specular?: boolean;
  material?: MaterialKind;
  tint?: string | null;
  /** Default: "capsule". */
  radius?: RadiusSpec;
  /** The toolbar floats over content (a window's toolbar over a scrolling page). */
  floating?: boolean;
  appearance?: Appearance;
  /** Default: "horizontal". */
  orientation?: "horizontal" | "vertical";
}

const itemSelector = "[data-lg-toolbar-item]";
const unsplit: { shapes: Shape[]; moving: boolean } = { shapes: [], moving: false };
const partSelector = "[data-lg-toolbar-item],[data-lg-toolbar-separator],[data-lg-toolbar-spacer]";

/** The bar's own tools, separators and spacers, in order (not those of a menu or a nested bar). */
function partsOf(bar: HTMLElement): HTMLElement[] {
  return [...bar.querySelectorAll<HTMLElement>(partSelector)].filter(
    (part) => part.closest("[data-lg-toolbar]") === bar && !part.closest("[data-lg-menu-popup]"),
  );
}

type Piece = Pick<ToolRun, "tools" | "rect" | "places">;

/** How far a pressed toolbar follows the finger, px. */
const PULL = 12;

/** Whether a `GlassToolbar` moves this tool along with the rest of its glass. */
const Moved = createContext(false);

/**
 * The toolbar's pieces of glass: one per run of tools between spacers, each as tall as the bar
 * and reaching its padding past the first and last tool of the run. Without spacers it is one,
 * the bar itself, with everything on it.
 */
function piecesOf(
  bar: HTMLElement,
  parts: readonly HTMLElement[] | null,
  vertical: boolean,
): Piece[] {
  const piece = (tools: readonly HTMLElement[], rects: readonly Rect[], rect: Rect): Piece => ({
    tools,
    rect,
    places: rects.map((r) => ({ ...r, x: r.x - rect.x, y: r.y - rect.y })),
  });
  if (!parts) {
    const tools = [...bar.children].filter(
      (child): child is HTMLElement =>
        child instanceof HTMLElement && !child.matches("[data-lg-canvas],[data-lg-ignore]"),
    );
    const whole = { x: 0, y: 0, width: bar.offsetWidth, height: bar.offsetHeight };
    return [
      piece(
        tools,
        tools.map((tool) => rectIn(tool, bar)),
        whole,
      ),
    ];
  }
  const style = getComputedStyle(bar);
  const start = Number.parseFloat(vertical ? style.paddingTop : style.paddingLeft) || 0;
  const end = Number.parseFloat(vertical ? style.paddingBottom : style.paddingRight) || 0;
  const pieces: Piece[] = [];
  let tools: HTMLElement[] = [];
  let run: Rect[] = [];
  const flush = () => {
    if (run.length === 0) return;
    const from = Math.min(...run.map((r) => (vertical ? r.y : r.x))) - start;
    const to = Math.max(...run.map((r) => (vertical ? r.y + r.height : r.x + r.width))) + end;
    pieces.push(
      piece(
        tools,
        run,
        vertical
          ? { x: 0, y: from, width: bar.offsetWidth, height: to - from }
          : { x: from, y: 0, width: to - from, height: bar.offsetHeight },
      ),
    );
    tools = [];
    run = [];
  };
  for (const part of parts) {
    if (part.hasAttribute("data-lg-toolbar-spacer")) flush();
    else {
      tools.push(part);
      run.push(rectIn(part, bar));
    }
  }
  flush();
  return pieces;
}

/** Where a tool goes as the glass under it, `rect`, takes the shape of `body`. */
function carried(body: Rect, rect: Rect, place: Rect): string {
  const sx = body.width / (rect.width || 1);
  const sy = body.height / (rect.height || 1);
  return faceTransform(
    {
      x: body.x + place.x * sx - place.x,
      y: body.y + place.y * sy - place.y,
      width: place.width * sx,
      height: place.height * sy,
    },
    place.width,
    place.height,
  );
}

function radiiOf(radius: RadiusSpec, rect: Rect): Radii {
  const half = Math.min(rect.width, rect.height) / 2;
  if (radius === "capsule") return [half, half, half, half];
  if (typeof radius === "number") {
    const r = Math.min(radius, half);
    return [r, r, r, r];
  }
  return [
    Math.min(radius[0], half),
    Math.min(radius[1], half),
    Math.min(radius[2], half),
    Math.min(radius[3], half),
  ];
}

/**
 * A row of tools on one piece of glass. A glass pill rests under the tool the pointer is over,
 * sliding from tool to tool, and concentric with the bar near its ends. The glass answers a press
 * on any of its tools as a whole, and melts into the menu one of them opens. Arrow keys, Home and
 * End move focus between the tools.
 */
export function GlassToolbar({
  specular,
  material,
  tint,
  radius = "capsule",
  floating,
  appearance,
  orientation = "horizontal",
  ref,
  children,
  onKeyDown,
  onPointerDown,
  onPointerOver,
  onPointerLeave,
  onFocus,
  onBlur,
  ...props
}: GlassToolbarProps) {
  const scene = useGlassScene();
  const engine = useGlassEngine();
  const {
    ref: surfaceRef,
    surface,
    element,
  } = useGlassSurface({
    specular,
    radius,
    material,
    tint,
    floating,
    appearance,
    body: true,
    labelsInGlass: undefined,
    bleed: undefined,
    // Room to grow and to follow the finger.
    overhang: engine ? 11 + PULL * 1.8 : undefined,
    overhangY: undefined,
    lensHeight: undefined,
  });
  const mergedRef = useMergedRef<HTMLDivElement>(surfaceRef, ref);
  const vertical = orientation === "vertical";
  // The bar's own parts when a spacer splits it, else null (one piece): found again only when
  // its tools change, not every frame.
  const split = useRef<HTMLElement[] | null>(null);
  const machine = useMemo(
    () => engine?.createPressMachine({ pullLimit: PULL, reducedMotion: prefersReducedMotion }),
    [engine],
  );
  /** The press under way: the bar's glass as it lay when it began, and which piece is pressed. */
  const pressed = useRef<{
    readonly pieces: readonly Piece[];
    readonly piece: Piece;
    readonly moved: readonly boolean[];
    body: Rect | undefined;
    ahead: Ahead<PressFrame> | undefined;
  } | null>(null);
  /** Tools whose glass a menu has. */
  const away = useRef(new Set<HTMLElement>());
  // Spacers split the bar into separate pieces of glass, re-measured whenever the layout may
  // have moved them.
  const wake = useSurfaceMotion(
    surface,
    "clusters",
    (_now, dt, s) => {
      const press = pressed.current;
      const parts = split.current;
      const given = away.current;
      if (!parts && !press) return unsplit;
      const pieces = press?.pieces ?? piecesOf(s.element, parts, vertical);
      const frame = press && machine ? machine.advance(dt) : null;
      const resting =
        !frame ||
        !machine ||
        (!frame.moving && !machine.pressed && frame.light === 0 && frame.scale === 1);
      if (press && frame && machine) {
        const { rect, tools, places } = press.piece;
        press.body = resting ? undefined : frame.body;
        press.ahead =
          scene?.controllers && frame.moving
            ? lookAhead(machine.revision, () => forecast(machine, (t) => machine.advance(t)))
            : undefined;
        tools.forEach((tool, i) => {
          if (!press.moved[i]) return;
          const place = places[i]!;
          glideStyle(
            scene,
            tool,
            { transform: resting ? "" : carried(frame.body, rect, place) },
            press.ahead?.plan((f) => ({ transform: carried(f.body, rect, place) })),
          );
        });
        if (resting) pressed.current = null;
      }
      if (resting && !parts) return unsplit;
      const shapes = pieces
        .filter((piece) => !piece.tools.some((tool) => given.has(tool)))
        .flatMap((piece): Shape[] => {
          const { rect } = piece;
          const radii = radiiOf(radius, rect);
          if (!resting && engine && piece === press?.piece)
            return engine.pressShapes(frame, radii).map((shape) => ({
              ...shape,
              rect: { ...shape.rect, x: shape.rect.x + rect.x, y: shape.rect.y + rect.y },
            }));
          return [
            {
              role: "body",
              rect,
              radii,
              lift: 0,
              magnify: 1,
              alpha: 1,
              merge: 0,
              tint: null,
              light: 0,
            },
          ];
        });
      return { shapes, moving: frame?.moving ?? false };
    },
    "layout",
  );

  const release = useRef<(() => void) | null>(null);
  const start = (event: PointerEvent<HTMLElement>) => {
    const item = itemOf(event.target);
    const view = element?.ownerDocument.defaultView;
    if (event.defaultPrevented || event.button !== 0 || !item || !element || !machine || !view)
      return;
    if (item.matches("[aria-disabled=true]") || release.current) return;
    const pieces =
      pressed.current?.pieces.some((piece) => piece.tools.some((tool) => tool.contains(item))) &&
      pressed.current
        ? pressed.current.pieces
        : piecesOf(element, split.current, vertical);
    const piece = pieces.find(({ tools }) => tools.some((tool) => tool.contains(item)));
    if (!piece) return;
    const before = pressed.current;
    if (before && before.piece !== piece)
      before.piece.tools.forEach((tool, i) => {
        if (before.moved[i]) glideStyle(scene, tool, { transform: "" });
      });
    pressed.current = {
      pieces,
      piece,
      // Leave an author's own inline transform alone.
      moved:
        before?.piece === piece ? before.moved : piece.tools.map((tool) => !tool.style.transform),
      body: undefined,
      ahead: undefined,
    };
    const box = inWindow(piece.rect, element);
    const point = (at: { clientX: number; clientY: number }) => ({
      x: ((at.clientX - box.x) * piece.rect.width) / (box.width || 1),
      y: ((at.clientY - box.y) * piece.rect.height) / (box.height || 1),
    });
    const { pointerId } = event;
    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      machine.move(point(e));
      wake();
    };
    const up = (e: globalThis.PointerEvent) => {
      if (e.pointerId === pointerId) release.current?.();
    };
    release.current = () => {
      view.removeEventListener("pointermove", move, true);
      view.removeEventListener("pointerup", up, true);
      view.removeEventListener("pointercancel", up, true);
      view.removeEventListener("blur", letGo);
      release.current = null;
      machine.release();
      wake();
    };
    const letGo = () => release.current?.();
    view.addEventListener("pointermove", move, true);
    view.addEventListener("pointerup", up, true);
    view.addEventListener("pointercancel", up, true);
    view.addEventListener("blur", letGo);
    machine.size(piece.rect.width, piece.rect.height);
    machine.press(point(event));
    wake();
  };
  useIsomorphicLayoutEffect(
    () => () => {
      release.current?.();
      const press = pressed.current;
      press?.piece.tools.forEach((tool, i) => {
        if (press.moved[i]) glideStyle(scene, tool, { transform: "" });
      });
      pressed.current = null;
    },
    [machine, scene],
  );

  const runOf = useCallback(
    (tool: HTMLElement): ToolRun | null => {
      if (!element) return null;
      const held = pressed.current;
      const has = (piece: Piece) => piece.tools.some((part) => part.contains(tool));
      const pieces = held?.pieces ?? piecesOf(element, split.current, vertical);
      const piece = pieces.find(has);
      if (!piece) return null;
      const press = () => (pressed.current && has(pressed.current.piece) ? pressed.current : null);
      return {
        ...piece,
        bar: element,
        body: () => press()?.body,
        ahead: () => press()?.ahead,
        give(gone) {
          for (const part of piece.tools) {
            part.toggleAttribute("data-lg-absorbed", gone);
            if (gone) away.current.add(part);
            else away.current.delete(part);
          }
          // The other pieces of a split bar stay.
          element.toggleAttribute(
            "data-lg-hidden",
            pieces.every(({ tools }) => tools.some((part) => away.current.has(part))),
          );
          wake();
        },
      };
    },
    [element, vertical, wake],
  );
  useIsomorphicLayoutEffect(() => {
    if (!element || !surface) return;
    toolRuns.set(element, runOf);
    return () => {
      toolRuns.delete(element);
    };
  }, [element, surface, runOf]);
  useIsomorphicLayoutEffect(() => {
    if (!element) return;
    // A tool that changes size (a label that changes) moves the runs after it.
    const resized = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => wake()) : null;
    const find = () => {
      const all = partsOf(element);
      split.current = all.some((part) => part.hasAttribute("data-lg-toolbar-spacer")) ? all : null;
      if (!resized) return;
      resized.disconnect();
      for (const part of split.current ?? []) resized.observe(part);
    };
    find();
    const changed = new MutationObserver(() => {
      find();
      wake();
    });
    changed.observe(element, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        "data-lg-toolbar",
        "data-lg-toolbar-item",
        "data-lg-toolbar-separator",
        "data-lg-toolbar-spacer",
        "data-lg-menu-popup",
      ],
    });
    wake();
    return () => {
      changed.disconnect();
      resized?.disconnect();
      split.current = null;
    };
  }, [element, wake]);
  const [hovered, setHovered] = useState<HTMLElement | null>(null);
  const [focused, setFocused] = useState<HTMLElement | null>(null);

  const itemOf = (target: EventTarget | null): HTMLElement | null => {
    if (!(target instanceof Element) || !element) return null;
    const item = target.closest<HTMLElement>(itemSelector);
    return item && element.contains(item) && !item.matches(":disabled") ? item : null;
  };

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || !element) return;
    const items = [...element.querySelectorAll<HTMLElement>(itemSelector)].filter(
      (item) => !item.matches(":disabled"),
    );
    const current = items.findIndex((item) => item === document.activeElement);
    if (current < 0) return;
    const forward = orientation === "horizontal" ? "ArrowRight" : "ArrowDown";
    const back = orientation === "horizontal" ? "ArrowLeft" : "ArrowUp";
    const rtl = orientation === "horizontal" && getComputedStyle(element).direction === "rtl";
    let next: number;
    if (event.key === forward) next = current + (rtl ? -1 : 1);
    else if (event.key === back) next = current + (rtl ? 1 : -1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else return;
    event.preventDefault();
    items[(next + items.length) % items.length]?.focus();
  };

  return (
    <div
      role="toolbar"
      aria-orientation={orientation}
      data-lg-toolbar=""
      data-orientation={orientation}
      {...props}
      ref={mergedRef}
      onKeyDown={chain(keyDown, onKeyDown)}
      onPointerDown={chain(start, onPointerDown)}
      onPointerOver={chain((event: PointerEvent<HTMLDivElement>) => {
        if (event.pointerType === "mouse" || event.pointerType === "pen")
          setHovered(itemOf(event.target));
      }, onPointerOver)}
      onPointerLeave={chain(() => setHovered(null), onPointerLeave)}
      onFocus={chain((event: { target: EventTarget }) => {
        const item = itemOf(event.target);
        setFocused(item && item.matches(":focus-visible") ? item : null);
      }, onFocus)}
      onBlur={chain(() => setFocused(null), onBlur)}
    >
      <SurfaceContext value={surface}>
        <GlassHighlight target={hovered ?? focused} />
        <Moved value>{children}</Moved>
      </SurfaceContext>
    </div>
  );
}

export interface GlassToolbarButtonProps extends ComponentPropsWithRef<"button"> {}

/** One tool: a real button, usually holding an icon (give it an `aria-label`). */
export function GlassToolbarButton({ type = "button", ...props }: GlassToolbarButtonProps) {
  // The glass it is on moves as a whole; one without a toolbar moves by itself.
  const Button = useContext(Moved) ? "button" : ActionButton;
  return <Button type={type} data-lg-toolbar-item="" {...props} />;
}

/** A thin rule between groups of tools. */
export function GlassToolbarSeparator(props: ComponentPropsWithRef<"span">) {
  return <span role="separator" data-lg-toolbar-separator="" {...props} />;
}

export interface GlassToolbarSpacerProps extends Omit<ComponentPropsWithRef<"span">, "children"> {
  /**
   * "flexible" fills the room the bar has (give the bar a width); "fixed" keeps a standard gap.
   * Either way the tools on each side become separate pieces of glass. Default: "flexible".
   */
  sizing?: "fixed" | "flexible";
}

/** Splits the toolbar into separate pieces of glass, with space between them. */
export function GlassToolbarSpacer({ sizing = "flexible", ...props }: GlassToolbarSpacerProps) {
  return <span aria-hidden="true" data-lg-toolbar-spacer="" data-sizing={sizing} {...props} />;
}
