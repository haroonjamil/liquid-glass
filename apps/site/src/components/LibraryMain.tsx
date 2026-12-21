import { GlassScene } from "@moerat/liquid-glass/react";
import type { TintAmount } from "@moerat/liquid-glass/react";
import {
  lazy,
  Suspense,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { CSSProperties, MouseEvent } from "react";
import { CodeBlock, CopyButton } from "../code-highlight";
import { enter, prefersReducedMotion } from "../motion";
import { neighboursOf } from "../demos/registry";
import type { Entry, Values } from "../demos/registry";
import { hrefOf, PHOTO_BY_ID, PHOTOS } from "../site";
import type { Backdrop, PhotoId, StageMode, View } from "../site";
import { ComponentDocs } from "./ComponentDocs";
import { FrameMeter } from "./FrameMeter";
import { Seg } from "./Seg";

const TintPicker = lazy(() =>
  import("./TintPicker").then((picker) => ({ default: picker.TintPicker })),
);

interface LibraryMainProps {
  readonly entry: Entry;
  readonly values: Values;
  readonly onChangeValue: (key: string, value: string) => void;
  readonly backdrop: Backdrop;
  readonly onBackdrop: (backdrop: Backdrop) => void;
  /** The photo the Photo backdrop shows. */
  readonly photo: PhotoId;
  readonly onPhoto: (photo: PhotoId) => void;
  readonly onNavigate: (event: MouseEvent<HTMLAnchorElement>, view: View) => void;
  readonly contentPhase: "idle" | "out" | "in";
  /** +1 when the new component sits below the last one in the list, -1 above. */
  readonly contentDir: 1 | -1;
}

const BACKDROPS = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "photo", label: "Photo" },
] as const;

const MODES = [
  { value: "preview", label: "Preview" },
  { value: "code", label: "Code" },
] as const;

export function LibraryMain({
  entry,
  values,
  onChangeValue,
  backdrop,
  onBackdrop,
  photo,
  onPhoto,
  onNavigate,
  contentPhase,
  contentDir,
}: LibraryMainProps) {
  const [targetMode, setTargetMode] = useState<StageMode>("preview");
  const [fps, setFps] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("fps") === "1",
  );
  const [meterHost, setMeterHost] = useState<HTMLDivElement | null>(null);
  const [shownMode, setShownMode] = useState<StageMode>("preview");
  const [modePhase, setModePhase] = useState<"idle" | "out" | "in">("idle");
  const swapTimer = useRef<number | null>(null);
  const demoBodyRef = useRef<HTMLDivElement>(null);
  const valuesSig = JSON.stringify(values, (key, value) => (key === "color" ? undefined : value));
  const lastValues = useRef({ id: entry.id, valuesSig });
  // Keep the previous backdrop over the scene while the new image arrives.
  const [veil, setVeil] = useState<{
    readonly fromBackdrop: Backdrop;
    readonly fromPhoto: PhotoId;
    readonly id: number;
  } | null>(null);
  const coverCut = () => {
    if (!prefersReducedMotion() && targetMode === "preview")
      setVeil({ fromBackdrop: backdrop, fromPhoto: photo, id: Date.now() });
  };

  const changeBackdrop = (next: Backdrop) => {
    if (next === backdrop) return;
    coverCut();
    onBackdrop(next);
  };

  const changePhoto = (next: PhotoId) => {
    if (next === photo) return;
    if (backdrop === "photo") coverCut();
    onPhoto(next);
  };

  const activePhoto = PHOTO_BY_ID.get(photo) ?? PHOTOS[0]!;
  const photoStyle = (id: PhotoId) =>
    ({ "--stage-photo": `url(${(PHOTO_BY_ID.get(id) ?? PHOTOS[0]!).src})` }) as CSSProperties;

  // Keep the scene (and any shader compilation in progress) across demos. Only
  // the demo itself and its local controls should start over on navigation.
  const [activeEntry, setActiveEntry] = useState(entry.id);
  if (activeEntry !== entry.id) {
    setActiveEntry(entry.id);
    setTargetMode("preview");
    setShownMode("preview");
    setModePhase("idle");
    setVeil(null);
  }
  useLayoutEffect(() => {
    return () => {
      if (swapTimer.current !== null) window.clearTimeout(swapTimer.current);
      swapTimer.current = null;
    };
    // Cancel a mode swap if its demo is replaced.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.id]);

  useEffect(() => {
    const last = lastValues.current;
    lastValues.current = { id: entry.id, valuesSig };
    if (last.id !== entry.id || last.valuesSig === valuesSig) return;
    if (prefersReducedMotion()) return;
    const el = demoBodyRef.current;
    if (!el || typeof el.animate !== "function") return;
    // The demo re-settles from where it is: a quick dip that reads as "this changed", short
    // enough that clicking through options never waits on it.
    el.animate(
      [
        { opacity: 0.55, transform: "scale(0.985)" },
        { opacity: 1, transform: "scale(1)" },
      ],
      { duration: 240, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
    );
  }, [entry.id, valuesSig]);

  const switchMode = (next: StageMode) => {
    if (next === targetMode) return;
    setTargetMode(next);
    if (swapTimer.current !== null) {
      window.clearTimeout(swapTimer.current);
      swapTimer.current = null;
    }
    if (prefersReducedMotion()) {
      setShownMode(next);
      setModePhase("idle");
      return;
    }
    setModePhase("out");
    swapTimer.current = window.setTimeout(() => {
      setShownMode(next);
      setModePhase("in");
      swapTimer.current = window.setTimeout(() => {
        setModePhase("idle");
        swapTimer.current = null;
      }, 220);
    }, 90);
  };

  const snippet = entry.code(values);
  const deferredSnippet = useDeferredValue(snippet);
  const docs = useMemo(
    () => (
      <ComponentDocs key={entry.id} entry={entry} snippet={deferredSnippet} style={enter(300, 4)} />
    ),
    [entry, deferredSnippet],
  );
  const { prev, next } = neighboursOf(entry.id);
  const Demo = entry.Demo;
  const demo = (
    <div ref={demoBodyRef} className="demo-stage-body">
      <Demo key={entry.id} values={values} backdrop={backdrop} />
    </div>
  );
  const isCode = targetMode === "code";

  const sceneTint: TintAmount | undefined =
    entry.id === "materials" ? ((values.tint as TintAmount | undefined) ?? "default") : undefined;
  const sceneAdaptive = entry.id === "materials" ? values.adaptive !== "off" : true;

  return (
    <main className="lib-main">
      <div
        className="lib-content"
        data-phase={contentPhase}
        style={{ "--dir": contentDir } as CSSProperties}
      >
        <header className="lib-head" data-in="" style={enter(60, 10)}>
          <div className="lib-title-row">
            <h1>{entry.name}</h1>
            <span className="export-name">{entry.exportName}</span>
          </div>
          {entry.summary && <p className="lib-summary">{entry.summary}</p>}
        </header>

        <div className="stage-bar" data-in="" style={enter(140, 6)}>
          <Seg items={MODES} value={targetMode} onChange={switchMode} label="View" />

          <div className="bar-right">
            <Seg
              className="bar-backdrops"
              items={BACKDROPS}
              value={backdrop}
              onChange={changeBackdrop}
              label="Stage backdrop"
              inert={isCode}
            />
            <div
              className="bar-photos"
              role="group"
              aria-label="Preview photo"
              data-shown={backdrop === "photo" && !isCode ? "" : undefined}
              inert={backdrop !== "photo" || isCode}
            >
              {PHOTOS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="bar-photo"
                  aria-label={p.label}
                  title={p.label}
                  aria-pressed={photo === p.id}
                  onClick={() => changePhoto(p.id)}
                >
                  {backdrop === "photo" && (
                    <img
                      alt=""
                      src={p.src}
                      decoding="async"
                      fetchPriority={photo === p.id ? "high" : "low"}
                    />
                  )}
                </button>
              ))}
            </div>
            <span className="bar-sep" aria-hidden="true" data-hidden={isCode ? "" : undefined} />
            <div className="preview-tools">
              {!isCode && (
                <button
                  type="button"
                  className="fps-toggle"
                  aria-pressed={fps}
                  onClick={() => setFps((value) => !value)}
                >
                  FPS
                </button>
              )}
              <CopyButton text={snippet} />
            </div>
          </div>
        </div>

        <div
          className="stage-shell"
          data-mode-phase={modePhase}
          data-tall={
            entry.id === "menu" || entry.id === "popover" || entry.id === "action-sheet"
              ? ""
              : undefined
          }
          // Not part of the entrance: the stage is where the glass appears, and fading it in
          // would hold its first frames back and composite each at partial opacity.
          style={{ ["--stage-h" as string]: `${entry.stageHeight ?? 340}px` }}
        >
          {shownMode === "code" ? (
            <div className="code-stage">
              <CodeBlock code={snippet} />
            </div>
          ) : (
            <GlassScene
              className="stage"
              data-backdrop={backdrop}
              data-photo-tone={backdrop === "photo" ? activePhoto.appearance : undefined}
              style={backdrop === "photo" ? photoStyle(photo) : undefined}
              appearance={
                backdrop === "dark"
                  ? "dark"
                  : backdrop === "photo"
                    ? activePhoto.appearance
                    : "light"
              }
              tintAmount={sceneTint}
              adaptive={sceneAdaptive}
            >
              {demo}
              {fps && meterHost && <FrameMeter key={entry.id} host={meterHost} demo={entry.name} />}
            </GlassScene>
          )}
          {veil && shownMode === "preview" && (
            <div
              key={veil.id}
              className="stage-veil"
              data-backdrop={veil.fromBackdrop}
              style={veil.fromBackdrop === "photo" ? photoStyle(veil.fromPhoto) : undefined}
              aria-hidden="true"
              onAnimationEnd={() =>
                setVeil((current) => (current?.id === veil.id ? null : current))
              }
            />
          )}
        </div>

        {fps && shownMode === "preview" && <div ref={setMeterHost} />}
        <div className="playground" data-in="" style={enter(240, 4)}>
          {(entry.color
            ? entry.controls
            : [
                ...entry.controls,
                {
                  key: "strength",
                  label: "Tint strength",
                  options: [
                    { value: "regular", label: "Regular" },
                    { value: "strong", label: "Strong" },
                  ],
                },
              ]
          ).map((control) => {
            if (entry.id === "menu" && control.key === "align" && values.opens === "context")
              return null;
            const selected = values[control.key] ?? control.options[0]?.value ?? "";
            return (
              <div key={control.key} className="pg-row">
                <span className="pg-label">{control.label}</span>
                <div className="pg-options" role="group" aria-label={control.label}>
                  {control.options.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={selected === opt.value}
                      onClick={() => onChangeValue(control.key, opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          <div className="pg-row">
            <span className="pg-label">Color</span>
            <Suspense fallback={<span className="pg-color-placeholder" />}>
              <TintPicker
                key={entry.id}
                value={values.color ?? entry.color}
                initial={entry.color}
                onChange={(color) => onChangeValue("color", color)}
              />
            </Suspense>
          </div>
        </div>

        {docs}

        <nav
          className="prev-next"
          aria-label="Component pagination"
          data-in=""
          style={enter(300, 0)}
        >
          {prev ? (
            <a
              className="pn-link pn-prev"
              href={hrefOf({ kind: "liquid-glass", id: prev.id })}
              onClick={(event) => onNavigate(event, { kind: "liquid-glass", id: prev.id })}
            >
              <span className="pn-arrow" aria-hidden="true">
                ←
              </span>
              <span>{prev.name}</span>
            </a>
          ) : (
            <span />
          )}
          {next ? (
            <a
              className="pn-link pn-next"
              href={hrefOf({ kind: "liquid-glass", id: next.id })}
              onClick={(event) => onNavigate(event, { kind: "liquid-glass", id: next.id })}
            >
              <span>{next.name}</span>
              <span className="pn-arrow" aria-hidden="true">
                →
              </span>
            </a>
          ) : (
            <span />
          )}
        </nav>
      </div>
    </main>
  );
}
