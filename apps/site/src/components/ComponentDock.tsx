import { useEffect, useRef, useState } from "react";
import type { MouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { GROUPS, REGISTRY } from "../demos/registry";
import { EXAMPLES } from "../examples/registry";
import { ComponentIcon, ExampleIcon } from "../icons";
import { hrefOf, SITE } from "../site";
import type { View } from "../site";
import { ThemeToggle } from "./ThemeToggle";

interface ComponentDockProps {
  readonly current: View;
  readonly onNavigate: (event: MouseEvent<HTMLAnchorElement>, view: View) => void;
  readonly className?: string;
}

interface Stop {
  readonly name: string;
  readonly icon: ReactNode;
  readonly view: View;
}

const EXAMPLE_STOPS: readonly Stop[] = EXAMPLES.map((example) => ({
  name: example.name,
  icon: <ExampleIcon id={example.id} size={16} />,
  view: { kind: "examples", id: example.id },
}));
const COMPONENT_GROUPS = GROUPS.map((group) => ({
  label: group.label,
  stops: REGISTRY.filter((entry) => entry.group === group.id).map((entry): Stop => ({
    name: entry.name,
    icon: <ComponentIcon id={entry.icon} size={16} />,
    view: { kind: "liquid-glass", id: entry.id },
  })),
}));
const SHEET = [{ label: "Examples", stops: EXAMPLE_STOPS }, ...COMPONENT_GROUPS];
const COMPONENT_STOPS = COMPONENT_GROUPS.flatMap((group) => group.stops);
// Release past this distance, or faster than this speed, and the sheet closes.
const DISMISS_PX = 96;
const DISMISS_VELOCITY = 0.11; // px per ms

/**
 * The narrow-screen way around the library: a dock pinned to the bottom of the screen, in
 * thumb reach wherever the page is scrolled. Previous and next step through the list; the
 * name opens a sheet with every example and component, which a downward swipe dismisses.
 */
export function ComponentDock({ current, onNavigate, className }: ComponentDockProps) {
  const [open, setOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ id: number; startY: number; startT: number; dy: number } | null>(null);
  // Previous and next stay within the list the page belongs to.
  const list = current.kind === "examples" ? EXAMPLE_STOPS : COMPONENT_STOPS;
  const here = hrefOf(current);
  const index = Math.max(
    0,
    list.findIndex((stop) => hrefOf(stop.view) === here),
  );
  const stop = list[index]!;
  const prev = list[index - 1];
  const next = list[index + 1];

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    sheetRef.current?.querySelector<HTMLElement>('[aria-current="page"]')?.focus({
      preventScroll: true,
    });
    return () => {
      root.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus({ preventScroll: true });
  };

  const go = (event: MouseEvent<HTMLAnchorElement>, to: Stop) => {
    setOpen(false);
    onNavigate(event, to.view);
  };

  // Swipe-to-dismiss on the sheet's grip: tracks the finger 1:1 downward, resists upward.
  const onGripDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current) return;
    drag.current = { id: event.pointerId, startY: event.clientY, startT: event.timeStamp, dy: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
    sheetRef.current?.setAttribute("data-dragging", "");
  };

  const onGripMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    const sheet = sheetRef.current;
    if (!state || !sheet || event.pointerId !== state.id) return;
    const raw = event.clientY - state.startY;
    state.dy = raw >= 0 ? raw : -Math.sqrt(-raw) * 2;
    sheet.style.transform = `translateY(${state.dy.toFixed(1)}px)`;
  };

  const onGripUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    const sheet = sheetRef.current;
    if (!state || !sheet || event.pointerId !== state.id) return;
    drag.current = null;
    sheet.removeAttribute("data-dragging");
    sheet.style.transform = "";
    const velocity = state.dy / Math.max(1, event.timeStamp - state.startT);
    if (state.dy > DISMISS_PX || velocity > DISMISS_VELOCITY) close(false);
  };

  return (
    <>
      <nav className={["dock", className].filter(Boolean).join(" ")} aria-label="Liquid Glass">
        {prev ? (
          <a
            className="dock-step"
            href={hrefOf(prev.view)}
            aria-label={`Previous: ${prev.name}`}
            onClick={(event) => go(event, prev)}
          >
            <Chevron dir="left" />
          </a>
        ) : (
          <span className="dock-step" aria-hidden="true" data-off="" />
        )}
        <button
          ref={triggerRef}
          type="button"
          className="dock-current"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {stop.icon}
          <span className="dock-name" key={here}>
            {stop.name}
          </span>
          <span className="dock-count">
            {index + 1}/{list.length}
          </span>
        </button>
        {next ? (
          <a
            className="dock-step"
            href={hrefOf(next.view)}
            aria-label={`Next: ${next.name}`}
            onClick={(event) => go(event, next)}
          >
            <Chevron dir="right" />
          </a>
        ) : (
          <span className="dock-step" aria-hidden="true" data-off="" />
        )}
      </nav>

      <div
        className="sheet-scrim"
        data-open={open ? "" : undefined}
        aria-hidden="true"
        onClick={() => close(true)}
      />
      <div
        ref={sheetRef}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Examples and components"
        data-open={open ? "" : undefined}
        inert={!open}
      >
        <div
          className="sheet-grip"
          onPointerDown={onGripDown}
          onPointerMove={onGripMove}
          onPointerUp={onGripUp}
          onPointerCancel={onGripUp}
        >
          <span className="sheet-handle" aria-hidden="true" />
        </div>
        <div className="sheet-head">
          <a
            className="sheet-home"
            href="/"
            onClick={(event) => {
              setOpen(false);
              onNavigate(event, { kind: "home" });
            }}
          >
            {SITE.name}
          </a>
          <span className="sheet-end">
            <span className="sheet-title">Liquid Glass</span>
            <ThemeToggle />
          </span>
        </div>
        <div className="sheet-body">
          {SHEET.map((group) => (
            <div key={group.label} className="sheet-group">
              <h2>{group.label}</h2>
              {group.stops.map((item) => {
                const href = hrefOf(item.view);
                return (
                  <a
                    key={href}
                    href={href}
                    aria-current={href === here ? "page" : undefined}
                    onClick={(event) => go(event, item)}
                  >
                    {item.icon}
                    <span>{item.name}</span>
                  </a>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function Chevron({ dir }: { readonly dir: "left" | "right" }) {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={dir === "left" ? "M8.5 3.5 5 7l3.5 3.5" : "M5.5 3.5 9 7l-3.5 3.5"} />
    </svg>
  );
}
