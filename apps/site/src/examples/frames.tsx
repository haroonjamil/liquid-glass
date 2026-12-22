import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

/** An iPhone screen in points. The examples are laid out in these, whatever the window's size. */
export const SCREEN = { width: 393, height: 852 } as const;
/** The room the site's dock takes at the bottom of a narrow window. */
const DOCK = 92;

/** While an example fills the window: the page behind it stays put, and Escape leaves. */
function useFullScreen(full: boolean, onExit: () => void) {
  useEffect(() => {
    if (!full) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
  }, [full, onExit]);
}

function Exit({ onExit }: { readonly onExit: () => void }) {
  return (
    <button type="button" className="phone-exit" onClick={onExit}>
      <span aria-hidden="true">◀︎</span> Examples
    </button>
  );
}

interface FrameProps {
  /** Fill the window: what a real phone should do. */
  readonly full: boolean;
  readonly onExit: () => void;
  readonly children: ReactNode;
}

/**
 * An iPhone's screen at its real size in points, scaled down to fit the window. On a phone it
 * can fill the screen instead.
 */
export function Phone({ full, onExit, children }: FrameProps) {
  const slot = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const host = slot.current?.parentElement;
    if (!host) return;
    const fit = () => {
      // The whole phone shows without scrolling, below the page's title.
      const top = host.getBoundingClientRect().top + window.scrollY;
      const below = window.innerWidth < 1080 ? DOCK : 28;
      const height = (window.innerHeight - top - below) / SCREEN.height;
      const width = host.clientWidth / SCREEN.width;
      // Whole hundredths, so resizing a window doesn't redraw every label on each pixel.
      setScale(Math.floor(Math.min(1, width, Math.max(0.62, height)) * 100) / 100);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(host);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);

  useFullScreen(full, onExit);

  return (
    <div
      ref={slot}
      className="phone-slot"
      style={{ width: SCREEN.width * scale, height: SCREEN.height * scale }}
    >
      <div
        className="phone"
        data-full={full ? "" : undefined}
        style={full ? undefined : { transform: scale === 1 ? undefined : `scale(${scale})` }}
      >
        <div className="phone-screen">
          {children}
          {full && <Exit onExit={onExit} />}
        </div>
      </div>
    </div>
  );
}

/** An app in a window of its own, as wide as the page. */
export function Pane({ full, onExit, children }: FrameProps) {
  useFullScreen(full, onExit);
  return (
    <div className="pane" data-full={full ? "" : undefined}>
      <div className="pane-screen">
        {children}
        {full && <Exit onExit={onExit} />}
      </div>
    </div>
  );
}
