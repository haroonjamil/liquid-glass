import { useRef, type ReactNode, type Ref } from "react";
import { useControllable, useMergedRef } from "./hooks";
import { GlassSurface, type GlassSurfaceOwnProps } from "./surface";

interface Common extends Pick<
  GlassSurfaceOwnProps,
  "appearance" | "material" | "specular" | "tint" | "adaptive"
> {
  className?: string;
}

export interface GlassSearchFieldProps extends Common {
  label?: string;
  placeholder?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  ref?: Ref<HTMLInputElement>;
}

export interface GlassComposerProps extends GlassSearchFieldProps {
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
  ...glass
}: GlassSearchFieldProps & Partial<Pick<GlassComposerProps, "onSend" | "sendLabel">>) {
  const [text, change] = useControllable(value, defaultValue, onValueChange);
  const input = useRef<HTMLInputElement>(null);
  const merged = useMergedRef(input, ref);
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
    <GlassSurface {...glass} radius="capsule" data-lg-field={onSend ? "composer" : "search"}>
      {!onSend && <SymbolIcon path="M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6" />}
      <input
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
          if (!onSend && text && event.key === "Escape") {
            event.preventDefault();
            reset();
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
