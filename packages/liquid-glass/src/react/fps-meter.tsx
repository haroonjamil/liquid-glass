import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Appearance, MaterialKind, Shape } from "../protocol";
import { GlassButton } from "./button";
import {
  prefersReducedMotion,
  useGlassScene,
  useGlassSurface,
  useGlassTone,
  useSurfaceMotion,
} from "./hooks";

export interface GlassFpsMeterProps {
  className?: string;
  style?: CSSProperties;
  appearance?: Appearance;
  material?: MaterialKind;
}

const interval = 500;
const empty = { fps: null as number | null, draws: 0, ms: 0, history: Array<number>(30).fill(0) };

// The page can be smooth while the renderer sleeps. Count animation frames independently
// of the worker batches, without requesting a glass frame or enabling scene-wide telemetry.
function useMeter() {
  const scene = useGlassScene();
  const [sample, setSample] = useState(empty);
  useEffect(() => {
    if (!scene) return;
    let start: number | undefined;
    let frames = 0;
    let draws = 0;
    let time = 0;
    let presented = 0;
    let frame: number;
    const unsubscribe = scene.telemetry.subscribeWorker((counters) => {
      draws += counters["worker.glass"]?.count ?? 0;
      time += counters["worker.present"]?.ms ?? 0;
      presented += counters["worker.present"]?.count ?? 0;
    });
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (start === undefined) {
        start = now;
        return;
      }
      frames++;
      const elapsed = now - start;
      if (elapsed < interval - 1) return;
      const fps = Math.round((frames * 1000) / elapsed);
      const rate = Math.round((draws * 1000) / elapsed);
      const ms = presented ? time / presented : 0;
      setSample((last) => ({
        fps,
        draws: rate,
        ms,
        history: [...last.history.slice(1), rate],
      }));
      start = now;
      frames = draws = time = presented = 0;
    };
    const reset = () => {
      cancelAnimationFrame(frame);
      start = undefined;
      frames = draws = time = presented = 0;
      setSample(empty);
      if (!document.hidden) frame = requestAnimationFrame(tick);
    };
    reset();
    document.addEventListener("visibilitychange", reset);
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", reset);
    };
  }, [scene]);
  return sample;
}

function Bars({ history, mini = false }: { history: number[]; mini?: boolean }) {
  const values = mini ? history.slice(-9) : history;
  const peak = Math.max(60, ...values);
  return (
    <span data-lg-ignore="" data-lg-fps-bars={mini ? "mini" : "full"} aria-hidden="true">
      {values.map((value, i) => (
        <span
          // Each bar is a fixed time slot, with a new height on each sample.
          // oxlint-disable-next-line react/no-array-index-key
          key={i}
          style={{
            height: `${100 * Math.sqrt(value / peak)}%`,
            opacity: i === values.length - 1 ? 1 : 0.35 + (0.45 * i) / values.length,
          }}
        />
      ))}
    </span>
  );
}

// A floating panel normally follows the scene. Keep this one in the same tone as its button.
function Readout({
  sample,
  onTone,
}: {
  sample: typeof empty;
  onTone: (tone: Appearance | null) => void;
}) {
  const tone = useGlassTone();
  useLayoutEffect(() => onTone(tone), [tone, onTone]);
  return (
    <>
      <Bars history={sample.history} mini />
      <span data-lg-ignore="">{sample.fps ?? "…"} fps</span>
    </>
  );
}

function Details({
  id,
  sample,
  appearance,
  material,
  open,
}: GlassFpsMeterProps & {
  id: string;
  sample: typeof empty;
  open: boolean;
}) {
  const { ref, element, surface } = useGlassSurface({
    radius: 22,
    floating: true,
    appearance,
    material,
    overhang: 14,
  });
  const [anchor, setAnchor] = useState({ shift: 0, above: false });
  useLayoutEffect(() => {
    const parent = element?.parentElement;
    if (!element || !parent) return;
    const position = () => {
      const box = parent.getBoundingClientRect();
      const left = box.left + (box.width - element.offsetWidth) / 2;
      const shift = Math.max(12 - left, Math.min(0, innerWidth - 12 - left - element.offsetWidth));
      let top = 0;
      let bottom = innerHeight;
      for (let ancestor = parent.parentElement; ancestor; ancestor = ancestor.parentElement) {
        if (getComputedStyle(ancestor).overflowY === "visible") continue;
        const bounds = ancestor.getBoundingClientRect();
        top = Math.max(top, bounds.top);
        bottom = Math.min(bottom, bounds.bottom);
      }
      const above =
        box.bottom + element.offsetHeight + 24 > bottom && box.top - top > bottom - box.bottom;
      setAnchor({ shift, above });
    };
    position();
    window.addEventListener("resize", position);
    return () => window.removeEventListener("resize", position);
  }, [element]);

  // Both parts share a field so the rim runs continuously around the tip.
  useSurfaceMotion(surface, "pointer", (_now, _dt, s) => {
    const { width, height } = s.size;
    const body: Shape = {
      role: "body",
      rect: { x: 0, y: 0, width, height },
      radii: s.radii,
      lift: 0,
      magnify: 1,
      alpha: 1,
      merge: 18,
      tint: null,
      light: 0,
    };
    const tip: Shape = {
      ...body,
      rect: {
        x: width / 2 - anchor.shift - 5,
        y: anchor.above ? height - 1 : -11,
        width: 10,
        height: 12,
      },
      radii: [5, 5, 5, 5],
    };
    return { shapes: [body, tip], moving: false };
  });

  return (
    <section
      ref={ref}
      id={id}
      aria-label="Page performance"
      data-lg-fps-panel=""
      aria-hidden={!open}
      data-above={anchor.above || undefined}
      style={{
        left: `calc(50% + ${anchor.shift}px)`,
        transformOrigin: `calc(50% - ${anchor.shift}px) ${anchor.above ? "bottom" : "top"}`,
      }}
    >
      <strong>This page</strong>
      <span data-lg-fps-note="">Glass redraws when it moves or the content behind it changes.</span>
      <Bars history={sample.history} />
      <span data-lg-fps-axis="" aria-hidden="true">
        <span>15 s ago</span>
        <span>now</span>
      </span>
      <span data-lg-ignore="" data-lg-fps-stats="">
        <span>{sample.fps ?? "…"} fps</span>
        <span>
          {sample.draws
            ? `${sample.draws} ${sample.draws === 1 ? "draw" : "draws"} a second`
            : "Glass idle"}
        </span>
        <span>{sample.ms ? sample.ms.toFixed(2) : "0"} ms a frame</span>
      </span>
    </section>
  );
}

/** Live page FPS and the last fifteen seconds of glass draws in the nearest scene. */
export function GlassFpsMeter({ className, style, appearance, material }: GlassFpsMeterProps) {
  const sample = useMeter();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [tone, setTone] = useState<Appearance | null>(null);
  const [state, setState] = useState<"open" | "closing" | "closed">("closed");
  const open = state === "open";
  const close = useCallback(() => setState(prefersReducedMotion() ? "closed" : "closing"), []);
  useEffect(() => {
    if (state === "closing") {
      const timer = setTimeout(() => setState("closed"), 160);
      return () => clearTimeout(timer);
    }
    if (state !== "open") return;
    const outside = (e: Event) => {
      if (e.target instanceof Node && !root.current?.contains(e.target)) close();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [close, state]);

  return (
    <div data-lg-fps="" ref={root} className={className} style={style}>
      <GlassButton
        radius="capsule"
        appearance={appearance}
        material={material}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => (open ? close() : setState("open"))}
      >
        <Readout sample={sample} onTone={setTone} />
      </GlassButton>
      {state !== "closed" && (
        <Details
          open={open}
          id={id}
          sample={sample}
          appearance={appearance ?? tone ?? undefined}
          material={material}
        />
      )}
    </div>
  );
}
