import { useLayoutEffect, useRef } from "react";
import type { KeyboardEvent, ReactNode } from "react";

export interface SegItem<T extends string> {
  readonly value: T;
  readonly label: ReactNode;
}

interface SegProps<T extends string> {
  readonly items: readonly SegItem<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly label: string;
  /** "pill": a wash glides behind the active item. "underline": a rule glides under it. */
  readonly variant?: "pill" | "underline";
  /** "tabs" uses tablist semantics with arrow keys; "toggle" is a group of pressed buttons. */
  readonly semantics?: "toggle" | "tabs";
  readonly mono?: boolean;
  readonly inert?: boolean;
  readonly className?: string;
}

/**
 * A row of choices whose indicator glides to the active one. The indicator is positioned with
 * transform and width written straight to the element, so a change never re-renders the row
 * and a mid-flight change retargets from wherever the indicator is.
 */
export function Seg<T extends string>({
  items,
  value,
  onChange,
  label,
  variant = "pill",
  semantics = "toggle",
  mono = false,
  inert = false,
  className,
}: SegProps<T>) {
  const rowRef = useRef<HTMLDivElement>(null);
  const glideRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const row = rowRef.current;
    const glide = glideRef.current;
    if (!row || !glide) return;

    let placed = "";
    const place = (instant: boolean) => {
      const active = row.querySelector<HTMLElement>(`[data-value="${CSS.escape(value)}"]`);
      if (!active) return;
      const next = `${active.offsetLeft}+${active.offsetWidth}`;
      if (next === placed) return;
      placed = next;
      if (instant) glide.dataset.instant = "";
      glide.style.width = `${active.offsetWidth}px`;
      glide.style.transform = `translateX(${active.offsetLeft}px)`;
      if (instant) {
        void glide.offsetWidth;
        delete glide.dataset.instant;
      }
    };

    // First placement snaps; later ones glide. The active item moving or resizing
    // (a font swap, a wrap) snaps too. The row alone can't tell: a full-width one keeps its size.
    place(!("placed" in glide.dataset));
    glide.dataset.placed = "";
    const observer = new ResizeObserver(() => place(true));
    observer.observe(row);
    for (const item of row.querySelectorAll("button")) observer.observe(item);
    return () => observer.disconnect();
  }, [value]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (semantics !== "tabs") return;
    const index = items.findIndex((item) => item.value === value);
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step || index < 0) return;
    event.preventDefault();
    const next = items[(index + step + items.length) % items.length];
    if (!next) return;
    onChange(next.value);
    rowRef.current?.querySelector<HTMLElement>(`[data-value="${CSS.escape(next.value)}"]`)?.focus();
  };

  const tabs = semantics === "tabs";

  return (
    <div
      ref={rowRef}
      className={["seg", `seg-${variant}`, mono && "seg-mono", className].filter(Boolean).join(" ")}
      role={tabs ? "tablist" : "group"}
      aria-label={label}
      data-inert={inert ? "" : undefined}
      onKeyDown={onKeyDown}
    >
      <span ref={glideRef} className="seg-glide" aria-hidden="true" />
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            data-value={item.value}
            role={tabs ? "tab" : undefined}
            aria-selected={tabs ? active : undefined}
            aria-pressed={tabs ? undefined : active}
            tabIndex={inert || (tabs && !active) ? -1 : undefined}
            onClick={() => onChange(item.value)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
