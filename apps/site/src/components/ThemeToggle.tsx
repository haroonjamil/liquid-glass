import { useId, useSyncExternalStore } from "react";
import { readTheme, subscribeTheme, toggleTheme } from "../theme";

/** A sun in the light. In the dark its rays pull in and a second circle leaves a crescent. */
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeTheme, readTheme);
  const bite = useId();
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label="Dark mode"
      aria-pressed={theme === "dark"}
      onClick={toggleTheme}
    >
      <svg width={16} height={16} viewBox="0 0 16 16" aria-hidden="true">
        <mask id={bite}>
          <rect width={16} height={16} fill="#fff" />
          <circle className="theme-bite" cx={10.8} cy={5.6} r={4.6} fill="#000" />
        </mask>
        <circle
          className="theme-dot"
          cx={8}
          cy={8}
          r={5.5}
          fill="currentColor"
          mask={`url(#${bite})`}
        />
        <path
          className="theme-rays"
          d="M8 1.2v1.5M8 13.3v1.5M1.2 8h1.5M13.3 8h1.5M3.19 3.19l1.06 1.06M11.75 11.75l1.06 1.06M12.81 3.19l-1.06 1.06M4.25 11.75l-1.06 1.06"
          stroke="currentColor"
          strokeWidth={1.4}
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}
