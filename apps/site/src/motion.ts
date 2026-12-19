import type { CSSProperties } from "react";

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Entrance timing for one `[data-in]` block: when it starts on a first visit (page
 * navigations run the same order at half the delay) and how far it rises. The lead block
 * rises the most; support rises less; decoration passes 0 and only fades.
 */
export function enter(delayMs: number, risePx: number): CSSProperties {
  return { "--d": `${delayMs}ms`, "--rise": `${risePx}px` } as CSSProperties;
}
