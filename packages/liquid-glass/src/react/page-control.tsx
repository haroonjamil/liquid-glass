import { useRef, type ComponentPropsWithRef, type PointerEvent } from "react";
import { GlassSurface, type GlassSurfaceOwnProps } from "./surface";
import { capturePointer, chain, useControllable } from "./hooks";

export interface GlassPageControlProps
  extends
    Omit<ComponentPropsWithRef<"div">, "role" | "defaultValue" | "onChange" | "children">,
    Pick<GlassSurfaceOwnProps, "appearance" | "material" | "tint" | "adaptive"> {
  /** Total number of pages. */
  count: number;
  /** Current page, starting at zero. */
  value?: number;
  /** Initial page, starting at zero. Default: 0. */
  defaultValue?: number;
  /** Receives the zero-based page index during scrubbing. */
  onValueChange?: (value: number) => void;
  /** Largest number of dots shown at once, with a minimum of three. Default: 7. */
  maxVisible?: number;
  /** Hide the control when there is only one page. Default: false. */
  hidesForSinglePage?: boolean;
  disabled?: boolean;
}

const integer = (n: number) => (Number.isFinite(n) ? Math.trunc(n) : 0);

export function GlassPageControl({
  count,
  value,
  defaultValue = 0,
  onValueChange,
  maxVisible = 7,
  hidesForSinglePage = false,
  disabled = false,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onLostPointerCapture,
  onKeyDown,
  ...props
}: GlassPageControlProps) {
  const [raw, setPage] = useControllable(value, defaultValue, onValueChange);
  const drag = useRef<{
    id: number;
    start: number;
    first: number;
    pitch: number;
    rtl: boolean;
  } | null>(null);
  const total = Math.max(0, integer(count));
  const visible = Math.min(total, Math.max(3, integer(maxVisible)));
  const clamp = (i: number) => Math.max(0, Math.min(total - 1, integer(i)));
  const page = clamp(raw);
  const first = Math.min(total - visible, Math.max(0, page - Math.floor(visible / 2)));
  if (!total || (total === 1 && hidesForSinglePage)) return null;
  const scrub = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || disabled || e.pointerId !== d.id) return;
    const offset = (e.clientX - d.start) * (d.rtl ? -1 : 1);
    const delta = Math.round(offset / d.pitch);
    // Tapping the end padding selects the nearest visible dot. A captured
    // drag may continue past either end to reach pages outside the window.
    const index = e.type === "pointerdown" ? Math.min(visible - 1, Math.max(0, delta)) : delta;
    setPage(clamp(d.first + index));
  };
  const finish = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };
  return (
    <GlassSurface
      {...props}
      radius="capsule"
      floating
      role="slider"
      aria-label={props["aria-label"] ?? "Page"}
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={page + 1}
      aria-valuetext={props["aria-valuetext"] ?? `${page + 1} of ${total}`}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : (props.tabIndex ?? 0)}
      data-lg-pages=""
      onPointerDown={(e) => {
        onPointerDown?.(e);
        if (disabled || e.defaultPrevented || e.button !== 0 || drag.current) return;
        const el = e.currentTarget;
        const row = el.querySelector("[data-lg-dots]")!.getBoundingClientRect();
        const rtl = getComputedStyle(el).direction === "rtl";
        const pitch = row.width / visible || 16;
        drag.current = {
          id: e.pointerId,
          start: rtl ? row.right - pitch / 2 : row.left + pitch / 2,
          first,
          pitch,
          rtl,
        };
        capturePointer(el, e.pointerId);
        scrub(e);
      }}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        if (!e.defaultPrevented) scrub(e);
      }}
      onPointerUp={(e) => {
        onPointerUp?.(e);
        finish(e);
      }}
      onPointerCancel={(e) => {
        onPointerCancel?.(e);
        finish(e);
      }}
      onLostPointerCapture={(e) => {
        onLostPointerCapture?.(e);
        finish(e);
      }}
      onKeyDown={chain((e: React.KeyboardEvent<HTMLDivElement>) => {
        if (disabled || e.defaultPrevented) return;
        const dir = getComputedStyle(e.currentTarget).direction === "rtl" ? -1 : 1;
        const keys: Record<string, number> = {
          ArrowLeft: page - dir,
          ArrowRight: page + dir,
          ArrowUp: page + 1,
          ArrowDown: page - 1,
          Home: 0,
          End: total - 1,
          PageUp: page + visible,
          PageDown: page - visible,
        };
        if (!Object.hasOwn(keys, e.key)) return;
        e.preventDefault();
        setPage(clamp(keys[e.key]!));
      }, onKeyDown)}
    >
      <span data-lg-dots="" aria-hidden="true">
        {Array.from({ length: visible }, (_, i) => {
          const index = first + i;
          const edge = (i === 0 && first > 0) || (i === visible - 1 && first + visible < total);
          return (
            <span
              key={index}
              data-lg-dot=""
              data-edge={edge || undefined}
              data-selected={page === index || undefined}
            />
          );
        })}
      </span>
    </GlassSurface>
  );
}
