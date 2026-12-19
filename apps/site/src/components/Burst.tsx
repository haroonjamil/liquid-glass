import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type {
  CSSProperties,
  FocusEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
  RefObject,
} from "react";
import { prefersReducedMotion } from "../motion";

/** One piece of a burst: where it settles relative to the pointer, and how it's tilted. */
export interface BurstItem {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly rotate: number;
  readonly node: ReactNode;
}

export interface BurstSet {
  readonly items: readonly BurstItem[];
  readonly caption: string;
}

interface Active {
  readonly id: number;
  readonly set: BurstSet;
  readonly leaving: boolean;
  /** Pieces are laid out as an arc above the pointer and mirrored below when that fits. */
  readonly side: "above" | "below";
}

// Shrinking gaps: the lead piece lands first, the rest follow closer and closer together.
const DELAYS = [0, 34, 60, 80, 94, 104];
const EXIT_MS = 160;
// How far from the column's edges the burst's origin may go, so pieces stay on the page.
const EDGE = 118;
// Room the fan needs on its side of the pointer, inside the window.
const FAN_DEPTH = 230;

/**
 * Hovering a phrase throws a small fan of pieces out of the pointer: they spring out of it,
 * settle in an arc above it, and trail the pointer while it moves across the phrase. A soft
 * blur gathers behind them so the text underneath steps back. Touch shows it on tap.
 */
export function useBurst(hostRef: RefObject<HTMLElement | null>) {
  const [active, setActive] = useState<Active | null>(null);
  const clusterRef = useRef<HTMLSpanElement>(null);
  const target = useRef({ x: 0, y: 0 });
  const current = useRef({ x: 0, y: 0 });
  const frame = useRef<number | null>(null);
  const leaveTimer = useRef<number | null>(null);
  const nextId = useRef(1);

  useEffect(() => {
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current);
    };
  }, []);

  const pointFor = (clientX: number, clientY: number) => {
    const host = hostRef.current;
    if (!host) return { x: 0, y: 0 };
    const rect = host.getBoundingClientRect();
    const x = clientX - rect.left;
    const min = Math.min(EDGE, rect.width / 2);
    return { x: Math.min(rect.width - min, Math.max(min, x)), y: clientY - rect.top };
  };

  const write = () => {
    const el = clusterRef.current;
    if (el) {
      el.style.transform = `translate(${current.current.x.toFixed(1)}px, ${current.current.y.toFixed(1)}px)`;
    }
  };

  // The cluster trails the pointer with a little lag, so it reads as carried, not pinned.
  const follow = () => {
    const c = current.current;
    const t = target.current;
    c.x += (t.x - c.x) * 0.2;
    c.y += (t.y - c.y) * 0.2;
    write();
    if (Math.abs(t.x - c.x) > 0.2 || Math.abs(t.y - c.y) > 0.2) {
      frame.current = requestAnimationFrame(follow);
    } else {
      frame.current = null;
    }
  };

  const show = (set: BurstSet, point: { x: number; y: number }, clientY: number) => {
    if (leaveTimer.current !== null) {
      window.clearTimeout(leaveTimer.current);
      leaveTimer.current = null;
    }
    target.current = point;
    current.current = { ...point };
    const side =
      clientY + FAN_DEPTH < window.innerHeight || clientY < FAN_DEPTH ? "below" : "above";
    setActive({ id: nextId.current++, set, leaving: false, side });
  };

  const hide = () => {
    setActive((value) => (value && !value.leaving ? { ...value, leaving: true } : value));
    if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => {
      leaveTimer.current = null;
      setActive(null);
    }, EXIT_MS);
  };

  // Place the new cluster before paint, so the pieces spring out of the pointer.
  useLayoutEffect(() => {
    if (active && !active.leaving) write();
  }, [active]);

  const triggerProps = (set: BurstSet) => ({
    onPointerEnter: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      show(set, pointFor(event.clientX, event.clientY), event.clientY);
    },
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      target.current = pointFor(event.clientX, event.clientY);
      if (frame.current === null && !prefersReducedMotion()) {
        frame.current = requestAnimationFrame(follow);
      }
    },
    onPointerLeave: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      hide();
    },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.matches(":focus-visible")) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const y = rect.top + rect.height / 2;
      show(set, pointFor(rect.left + rect.width / 2, y), y);
    },
    onBlur: () => hide(),
  });

  const layer = active ? (
    <span
      ref={clusterRef}
      key={active.id}
      className="burst"
      data-leaving={active.leaving ? "" : undefined}
      data-side={active.side}
      aria-hidden="true"
    >
      <span className="burst-haze" />
      {active.set.items.map((item, index) => (
        <span
          key={item.key}
          className="burst-piece"
          style={
            {
              "--x": `${item.x}px`,
              "--y": `${item.y}px`,
              "--r": `${item.rotate}deg`,
              "--d": `${DELAYS[index] ?? 110}ms`,
            } as CSSProperties
          }
        >
          {item.node}
        </span>
      ))}
      <span className="burst-caption">{active.set.caption}</span>
    </span>
  ) : null;

  return { triggerProps, hide, layer };
}
