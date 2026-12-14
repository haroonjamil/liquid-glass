import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import {
  useControllable,
  useMergedRef,
  useGlassScene,
  useGlassSurfaceContext,
  useSurfaceMotion,
} from "./hooks";
import { GlassSurface, type GlassSurfaceOwnProps } from "./surface";

interface Common extends Pick<
  GlassSurfaceOwnProps,
  "appearance" | "material" | "specular" | "tint" | "adaptive"
> {
  className?: string;
}

interface FieldProps extends Common {
  label?: string;
  placeholder?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  ref?: Ref<HTMLInputElement>;
}

export interface GlassSearchFieldProps extends FieldProps {
  expandable?: boolean;
}

export interface GlassComposerProps extends FieldProps {
  onSend: (message: string) => void;
  sendLabel?: string;
}

export interface GlassNoticeProps extends Common {
  children: ReactNode;
  action?: { label: string; onClick: () => void };
  onDismiss?: () => void;
}

function SymbolIcon({ path }: { path: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

const cross = "M6 6l12 12M6 18 18 6";

// Keep the canvas and text layout fixed. Only the glass body's right end moves.
function SearchBody({ open }: { open: boolean }) {
  const scene = useGlassScene();
  const surface = useGlassSurfaceContext();
  const progress = useRef(Number(open));
  useLayoutEffect(() => {
    if (progress.current !== Number(open)) scene?.requestFrame();
  }, [scene, open]);
  useSurfaceMotion(surface, "search", (_now, dt, s) => {
    const target = Number(open);
    const distance = target - progress.current;
    progress.current =
      scene?.reducedMotion || Math.abs(distance) < 0.003
        ? target
        : progress.current + distance * (1 - Math.exp(-dt * 18));
    const width = s.size.width || s.element.offsetWidth;
    const height = s.size.height || s.element.offsetHeight;
    if (!height || !width) return { shapes: [], moving: false };
    const r = height / 2;
    return {
      moving: progress.current !== target,
      shapes: [
        {
          role: "body",
          rect: { x: 0, y: 0, width: height + (width - height) * progress.current, height },
          radii: [r, r, r, r],
          lift: 0,
          magnify: 1,
          alpha: 1,
          merge: 0,
          tint: null,
          light: 0,
        },
      ],
    };
  });
  return null;
}

function Field({
  label,
  placeholder,
  value,
  defaultValue = "",
  onValueChange,
  disabled,
  ref,
  onSend,
  sendLabel = "Send",
  expandable = false,
  ...glass
}: GlassSearchFieldProps & Partial<Pick<GlassComposerProps, "onSend" | "sendLabel">>) {
  const [text, change] = useControllable(value, defaultValue, onValueChange);
  const input = useRef<HTMLInputElement>(null);
  const merged = useMergedRef(input, ref);
  const toggle = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const open = !expandable || expanded || !!text;
  const close = () => {
    change("");
    setExpanded(false);
    toggle.current?.focus();
  };
  const icon = <SymbolIcon path="M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6" />;
  const reset = () => {
    change("");
    input.current?.focus();
  };
  const send = () => {
    if (!disabled && onSend && text.trim()) {
      onSend(text.trim());
      reset();
    }
  };
  return (
    <GlassSurface
      {...glass}
      radius="capsule"
      data-lg-expand={expandable ? String(open) : undefined}
      data-lg-field={onSend ? "composer" : "search"}
    >
      {expandable ? (
        <>
          <SearchBody open={open} />
          <button
            type="button"
            ref={toggle}
            disabled={disabled}
            aria-label={open ? "Close search" : label}
            aria-expanded={open}
            onClick={() => {
              if (open) close();
              else {
                setExpanded(true);
                input.current?.focus();
              }
            }}
          >
            {icon}
          </button>
        </>
      ) : (
        !onSend && icon
      )}
      <input
        tabIndex={open ? undefined : -1}
        aria-hidden={!open || undefined}
        ref={merged}
        type={onSend ? "text" : "search"}
        enterKeyHint={onSend ? "send" : "search"}
        aria-label={label}
        placeholder={placeholder ?? label}
        disabled={disabled}
        value={text}
        onChange={(event) => change(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (onSend && event.key === "Enter") {
            event.preventDefault();
            send();
          }
          if (!onSend && (text || expandable) && event.key === "Escape") {
            event.preventDefault();
            if (text) reset();
            else close();
          }
        }}
      />
      {onSend ? (
        <button
          type="button"
          data-lg-send=""
          aria-label={sendLabel}
          disabled={disabled || !text.trim()}
          onClick={send}
        >
          <SymbolIcon path="M12 20V4m-7 7 7-7 7 7" />
        </button>
      ) : (
        text && (
          <button type="button" aria-label="Clear search" disabled={disabled} onClick={reset}>
            <SymbolIcon path={cross} />
          </button>
        )
      )}
    </GlassSurface>
  );
}

export function GlassSearchField(props: GlassSearchFieldProps) {
  return <Field label="Search" {...props} />;
}

export interface GlassConnectionBannerProps extends Common {
  name: string;
  status?: ReactNode;
  battery?: number;
  icon?: ReactNode;
  /** Custom trailing content in place of the standard battery indicator. */
  accessory?: ReactNode;
  render?: GlassSurfaceOwnProps["render"];
}

export function GlassConnectionBanner({
  name,
  status = "Connected",
  battery,
  accessory,
  icon,
  ...glass
}: GlassConnectionBannerProps) {
  const level = battery === undefined ? null : Math.round(Math.min(100, Math.max(0, battery)));
  return (
    <GlassSurface
      material="clear"
      appearance="dark"
      tint="rgba(8,12,20,.24)"
      {...glass}
      radius="capsule"
      enter
      data-lg-connection=""
      as="output"
    >
      {icon ?? (
        <svg
          width="32"
          height="32"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="M3 15v-3a9 9 0 0 1 18 0v3" />
          <rect x="3" y="12" width="5" height="9" rx="2.5" />
          <rect x="16" y="12" width="5" height="9" rx="2.5" />
        </svg>
      )}
      <span data-lg-connection-copy="">
        <strong>{name}</strong>
        <span data-lg-connection-status="">{status}</span>
      </span>
      {accessory ??
        (level !== null && (
          <span data-lg-battery="">
            <svg viewBox="0 0 44 44" fill="none" strokeWidth="4" aria-hidden="true">
              <circle cx="22" cy="22" r="19" stroke="currentColor" opacity=".18" />
              <circle
                cx="22"
                cy="22"
                r="19"
                pathLength="100"
                stroke="#38dc77"
                strokeLinecap="round"
                strokeDasharray={`${level} 100`}
                strokeOpacity={level ? 1 : 0}
                transform="rotate(-90 22 22)"
              />
            </svg>
            <span aria-hidden="true">{level}</span>
            <span style={{ position: "absolute", clipPath: "inset(50%)", whiteSpace: "nowrap" }}>
              Battery {level}%
            </span>
          </span>
        ))}
    </GlassSurface>
  );
}

export function GlassComposer(props: GlassComposerProps) {
  return <Field label="Message" {...props} />;
}

export function GlassNotice({ children, action, onDismiss, ...glass }: GlassNoticeProps) {
  return (
    <GlassSurface {...glass} data-lg-notice="" radius={22}>
      <output>{children}</output>
      {action && (
        <button type="button" onClick={action.onClick}>
          {action.label}
        </button>
      )}
      {onDismiss && (
        <button type="button" aria-label="Dismiss" onClick={onDismiss}>
          <SymbolIcon path={cross} />
        </button>
      )}
    </GlassSurface>
  );
}
