import { useEffect, useRef } from "react";
import { autumn } from "../gust/autumn";
import { resting } from "../gust/flight";
import { createRenderer } from "../gust/renderer";
import { GUST_SECONDS } from "../gust/season";
import type { Piece, Season, Stage } from "../gust/season";
import { winter } from "../gust/winter";
import { prefersReducedMotion } from "../motion";
import { readTheme, subscribeTheme } from "../theme";

const SEASONS = { light: winter, dark: autumn };

function measure(): Stage {
  const head = document.querySelector<HTMLElement>(".site-head")!;
  const rule = head.querySelector<HTMLElement>(".site-rule")!;
  return {
    width: document.documentElement.clientWidth,
    height: window.innerHeight,
    left: head.offsetLeft,
    right: head.offsetLeft + head.offsetWidth,
    rule: head.offsetTop + rule.offsetTop,
  };
}

const wholeWindow = ({ width, height }: Stage) => ({ x: 0, y: 0, width, height });

// Multiples of four CSS pixels are whole device pixels at any display scale in quarter steps,
// so moving what's left to a smaller canvas doesn't nudge or soften it.
const snap = (v: number) => Math.floor(v / 4) * 4;
const restingPlace = (stage: Stage, { room }: Season) => ({
  x: snap(resting(stage) - room.width / 2),
  y: snap(stage.rule + 6 - room.height),
  ...room,
});

/** Plays the gust in a canvas inside `host`, and returns what takes it away again. */
function play(host: HTMLElement): (() => void) | undefined {
  const canvas = document.createElement("canvas");
  const renderer = createRenderer(canvas);
  if (!renderer) return;
  host.append(canvas);

  // The gust, what it left on the hairline, or that being brushed off to one side.
  let scene: "gust" | "rest" | 1 | -1 = "gust";
  let season: Season;
  let pieces: Piece[];
  let time = 0;
  // Counted from the first frame drawn, so a tab opened in the background waits to be seen.
  let start: number | null = null;
  let frame = 0;

  const draw = () => renderer.draw(season.look, pieces, time);

  /** Sets the scene again for the window and the theme as they are now. */
  const set = () => {
    const stage = measure();
    season = SEASONS[readTheme()];
    if (scene === "gust") pieces = [...season.thrown(stage), ...season.landed(stage)];
    else if (scene === "rest") pieces = season.landed(stage);
    else pieces = season.brushed(stage, scene);
    // Nothing moves at rest, so the canvas shrinks to what's left and can be touched.
    renderer.cover(scene === "rest" ? restingPlace(stage, season) : wholeWindow(stage));
    canvas.style.pointerEvents = scene === "rest" ? "auto" : "none";
    draw();
  };

  const tick = (now: number) => {
    start ??= now;
    time = Math.min((now - start) / 1000, GUST_SECONDS);
    if (time < GUST_SECONDS) {
      draw();
      frame = requestAnimationFrame(tick);
    } else if (scene === "gust") {
      scene = "rest";
      set();
    } else {
      stop();
    }
  };

  const fly = (next: typeof scene) => {
    scene = next;
    time = 0;
    start = null;
    set();
    frame = requestAnimationFrame(tick);
  };

  const stop = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", set);
    unsubscribe();
    renderer.dispose();
    canvas.remove();
  };

  window.addEventListener("resize", set);
  // The theme turns inside a crossfade of the whole page, and one season melts into the other.
  const unsubscribe = subscribeTheme(set);
  canvas.addEventListener("pointerenter", ({ offsetX }) =>
    fly(offsetX < canvas.clientWidth / 2 ? 1 : -1),
  );
  fly("gust");
  return stop;
}

/**
 * The first visit's entrance: a gust throws the season across the page while its front uncovers
 * the text (gust-front in styles.css). The wind dies, and a little of it comes to rest on the
 * header's hairline until the pointer brushes it off.
 */
export function GustIntro() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const seen = document.documentElement.classList.contains("calm-seen");
    if (seen || prefersReducedMotion()) return;
    return play(hostRef.current!);
  }, []);

  return <div ref={hostRef} className="gust" aria-hidden="true" />;
}
