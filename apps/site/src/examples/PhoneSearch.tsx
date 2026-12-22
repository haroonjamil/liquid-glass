import { GlassButton, GlassSurface } from "@moerat/liquid-glass/react";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Keyboard } from "./Keyboard";
import { usePresence } from "./presence";
import { CloseGlyph, MicGlyph, SearchGlyph } from "./symbols";

interface PhoneSearchProps {
  readonly open: boolean;
  /** The button it grows from is the small one, beside a folded tab bar. */
  readonly compact: boolean;
  /** How long it stays after closing, ms: until the button under it shows again. */
  readonly leaves: number;
  readonly placeholder: string;
  readonly query: string;
  readonly onQuery: (query: string) => void;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/** A search page: its button grows into the field and rides up on the keyboard. */
export function PhoneSearch(props: PhoneSearchProps) {
  const { mounted, shown } = usePresence(props.open, props.leaves);
  return mounted ? <SearchPage {...props} shown={shown} /> : null;
}

function SearchPage({
  shown,
  open,
  compact,
  placeholder,
  query,
  onQuery,
  onClose,
  children,
}: PhoneSearchProps & { readonly shown: boolean }) {
  // The keyboard makes way for the results once they are being looked through.
  const [typing, setTyping] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(query);
  latest.current = query;

  useEffect(() => {
    if (shown) input.current?.focus({ preventScroll: true });
  }, [shown]);

  return (
    <div
      className="ph-search"
      data-shown={shown ? "" : undefined}
      data-typing={shown && typing ? "" : undefined}
      data-compact={compact ? "" : undefined}
      role="dialog"
      aria-label="Search"
      inert={!open}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        onClose();
      }}
    >
      <div className="ph-search-page" onScroll={() => setTyping(false)}>
        <h2>Search</h2>
        {children}
      </div>

      <div className="ph-search-bar">
        <GlassSurface className="ph-field" radius="capsule" floating>
          <div className="ph-field-in">
            <SearchGlyph size={28} />
            <input
              ref={input}
              type="text"
              inputMode="none"
              enterKeyHint="search"
              autoComplete="off"
              aria-label={placeholder}
              placeholder={`${placeholder}…`}
              value={query}
              onFocus={() => setTyping(true)}
              onChange={(event) => onQuery(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && setTyping(false)}
            />
            <MicGlyph size={25} />
          </div>
        </GlassSurface>
        <GlassButton
          className="ph-round"
          radius="capsule"
          aria-label="Close search"
          onClick={onClose}
        >
          <CloseGlyph size={28} />
        </GlassButton>
      </div>

      <Keyboard
        empty={!query}
        onKey={(key) => {
          // A held key types again before the page has drawn the last one.
          latest.current = key === "back" ? latest.current.slice(0, -1) : latest.current + key;
          onQuery(latest.current);
        }}
        onSearch={() => setTyping(false)}
      />
    </div>
  );
}
