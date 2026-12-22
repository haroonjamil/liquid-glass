import { Suspense, useCallback, useState, useSyncExternalStore } from "react";
import type { CSSProperties, MouseEvent } from "react";
import { Seg } from "../components/Seg";
import { ENTRY_BY_ID } from "../demos/registry";
import { ComponentIcon } from "../icons";
import { enter } from "../motion";
import { hrefOf } from "../site";
import type { View } from "../site";
import { Pane, Phone } from "./frames";
import type { Example } from "./registry";
import "./examples.css";

const APPEARANCES = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
] as const;

const FRAMES = [
  { value: "phone", label: "iPhone" },
  { value: "pane", label: "Window" },
] as const;

/** Too narrow for a window: about the width of a phone. */
const NARROW = window.matchMedia("(width < 720px)");
const useNarrow = () =>
  useSyncExternalStore(
    (changed) => {
      NARROW.addEventListener("change", changed);
      return () => NARROW.removeEventListener("change", changed);
    },
    () => NARROW.matches,
  );

interface ExamplesMainProps {
  readonly example: Example;
  readonly onNavigate: (event: MouseEvent<HTMLAnchorElement>, view: View) => void;
  readonly contentPhase: "idle" | "out" | "in";
  readonly contentDir: 1 | -1;
}

/** Apple's font may only be shown where the system brings it. */
const APPLE = /Mac|iP(hone|ad|od)/.test(navigator.platform);

/** One example: an app in a phone or a window, with what to try in it and what it is made of. */
export function ExamplesMain({ example, onNavigate, contentPhase, contentDir }: ExamplesMainProps) {
  const [appearance, setAppearance] = useState<"light" | "dark">("dark");
  const [full, setFull] = useState(false);
  const exit = useCallback(() => setFull(false), []);
  const [chosen, setChosen] = useState<Example["frame"]>("phone");
  const narrow = useNarrow();
  const frame = example.phone ? (narrow ? "phone" : chosen) : example.frame;
  const { App, summary, tries, uses } = (frame === "phone" && example.phone) || example;
  const Frame = frame === "phone" ? Phone : Pane;

  return (
    <main className="lib-main ex-main" data-frame={frame} data-font={APPLE ? undefined : "inter"}>
      <div
        className="lib-content"
        // A finished animation still holds fixed children in place, so a full-screen example has none.
        data-phase={full ? "idle" : contentPhase}
        style={{ "--dir": contentDir } as CSSProperties}
      >
        <header className="lib-head" data-in="" style={enter(60, 10)}>
          <div className="lib-title-row">
            <h1>{example.name}</h1>
          </div>
          <p className="lib-summary">{summary}</p>
        </header>

        <div className="ex-layout">
          <div className="ex-controls" data-in="" style={enter(180, 4)}>
            {example.phone && !narrow && (
              <Seg items={FRAMES} value={chosen} onChange={setChosen} label="Shown as" />
            )}
            {example.appearances && (
              <Seg
                items={APPEARANCES}
                value={appearance}
                onChange={setAppearance}
                label="Appearance"
              />
            )}
            <button type="button" className="ex-full" onClick={() => setFull(true)}>
              Full screen
            </button>
          </div>

          <div className="ex-stage">
            <Frame full={full} onExit={exit}>
              <Suspense fallback={<div className="phone-loading" />}>
                <App key={example.id} appearance={example.appearances ? appearance : "dark"} />
              </Suspense>
            </Frame>
          </div>

          <div className="ex-side" data-in="" style={enter(240, 4)}>
            <section>
              <h2>Try</h2>
              <dl className="ex-tries">
                {tries.map(([gesture, result]) => (
                  <div key={gesture}>
                    <dt>{gesture}</dt>
                    <dd>{result}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section>
              <h2>Built with</h2>
              <ul className="ex-uses">
                {uses.map((id) => {
                  const entry = ENTRY_BY_ID.get(id);
                  if (!entry) return null;
                  const view: View = { kind: "liquid-glass", id };
                  return (
                    <li key={id}>
                      <a href={hrefOf(view)} onClick={(event) => onNavigate(event, view)}>
                        <ComponentIcon id={entry.icon} size={16} />
                        {entry.name}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
