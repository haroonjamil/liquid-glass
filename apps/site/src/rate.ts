/** Long enough for any transition or entrance on the site; another one starting extends it. */
const HOLD_MS = 1200;

let holdRate: ((ms: number) => void) | null = null;

/** For animations started from script, which send no events. */
export const fastFor = (ms: number): void => holdRate?.(ms);

/**
 * An iPhone or iPad runs a page's CSS animations at 60 Hz, even on a 120 Hz display. An endless
 * animation of a single pixel has the display refresh at 120 Hz, and the others with it, so one
 * plays while something on the page moves. Glass scenes do the same for their own motion.
 */
export function keepAnimationsFast(): void {
  if (!("GestureEvent" in window)) return;
  const mark = document.createElement("span");
  mark.className = "rate-mark";
  mark.setAttribute("aria-hidden", "true");
  let timer = 0;
  let until = 0;
  holdRate = (ms) => {
    if (!mark.isConnected) document.body.append(mark);
    until = Math.max(until, performance.now() + ms);
    window.clearTimeout(timer);
    timer = window.setTimeout(() => mark.remove(), until - performance.now());
  };
  const hold = ({ target }: Event) => {
    // Its own start, and that of the glass scenes' marks.
    if (target === mark || (target instanceof Element && target.closest("[data-lg-ignore]")))
      return;
    holdRate?.(HOLD_MS);
  };
  document.addEventListener("animationstart", hold, { capture: true, passive: true });
  document.addEventListener("transitionrun", hold, { capture: true, passive: true });
}
