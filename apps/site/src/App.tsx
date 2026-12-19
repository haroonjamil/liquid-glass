import { useCallback, useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { ComponentDock } from "./components/ComponentDock";
import { Home } from "./components/Home";
import { LibraryMain } from "./components/LibraryMain";
import { LibraryRail } from "./components/LibraryRail";
import { Polarity } from "./components/Polarity";
import { SiteHeader } from "./components/SiteHeader";
import { defaultValuesOf, ENTRY_BY_ID, REGISTRY } from "./demos/registry";
import type { Values } from "./demos/registry";
import { prefersReducedMotion } from "./motion";
import { hrefOf, parseRoute, PHOTO_BY_ID } from "./site";
import type { Backdrop, ComponentId, PhotoId, View } from "./site";

const BACKDROP_KEY = "lg-backdrop";
const PHOTO_KEY = "lg-photo";

function readPhoto(): PhotoId {
  try {
    const raw = localStorage.getItem(PHOTO_KEY);
    if (raw && PHOTO_BY_ID.has(raw as PhotoId)) return raw as PhotoId;
  } catch {
    // storage unavailable
  }
  return "dunes";
}

function readBackdrop(): Backdrop {
  try {
    const raw = localStorage.getItem(BACKDROP_KEY);
    if (raw === "light" || raw === "dark" || raw === "photo") return raw;
  } catch {
    // storage unavailable
  }
  return "photo";
}

// Page swaps: the old view leaves fast, the new one enters (see .view-enter in styles.css).
const VIEW_OUT_MS = 130;
const VIEW_IN_MS = 520;
// Component swaps inside the library: frequent, so one short move and no stagger.
const CONTENT_OUT_MS = 90;
const CONTENT_IN_MS = 240;
// The rail blurs the page only once the pointer settles on it, not as it passes over.
const ENGAGE_DELAY_MS = 90;

const ORDER = new Map(REGISTRY.map((entry, index) => [entry.id, index]));

function titleOf(view: View): string {
  switch (view.kind) {
    case "home":
      return "moerat";
    case "polarity":
      return "Polarity · moerat";
    case "liquid-glass": {
      if (view.id === "overview") return "Liquid Glass · moerat";
      const entry = ENTRY_BY_ID.get(view.id);
      return entry ? `${entry.name} · Liquid Glass · moerat` : "Liquid Glass · moerat";
    }
  }
}

function sameView(a: View, b: View): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "liquid-glass" && b.kind === "liquid-glass") return a.id === b.id;
  return true;
}

function initialRoute(): View {
  const parsed = parseRoute(window.location.pathname);
  if (parsed.redirect) {
    window.history.replaceState(null, "", parsed.redirect);
  }
  return parsed.view;
}

export function App() {
  const [shownView, setShownView] = useState<View>(initialRoute);
  const [targetView, setTargetView] = useState<View>(shownView);
  const [viewPhase, setViewPhase] = useState<"idle" | "out" | "in">("idle");
  const [contentPhase, setContentPhase] = useState<"idle" | "out" | "in">("idle");
  const [contentDir, setContentDir] = useState<1 | -1>(1);
  // The header lives on home and Polarity only; it leaves and returns with the page when a
  // navigation crosses into or out of the library.
  const [headerSwaps, setHeaderSwaps] = useState(false);
  const [backdrop, setBackdropState] = useState<Backdrop>(readBackdrop);
  const [photo, setPhotoState] = useState<PhotoId>(readPhoto);
  const [hot, setHotState] = useState<ComponentId | null>(null);
  const hotRef = useRef<ComponentId | null>(null);
  const engageTimer = useRef<number | null>(null);
  const [playground, setPlayground] = useState<Partial<Record<ComponentId, Values>>>({});
  const swapTimer = useRef<number | null>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem("calm-seen", "1");
    } catch {
      // storage unavailable
    }
    const id = window.setTimeout(() => {
      document.documentElement.classList.add("calm-seen");
    }, 1500);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    document.title = titleOf(targetView);
  }, [targetView]);

  useEffect(() => {
    return () => {
      if (swapTimer.current !== null) window.clearTimeout(swapTimer.current);
      if (engageTimer.current !== null) window.clearTimeout(engageTimer.current);
    };
  }, []);

  // Engaging waits for the pointer to settle; moving between items while engaged and leaving
  // the rail are immediate.
  const setHot = useCallback((id: ComponentId | null) => {
    if (engageTimer.current !== null) {
      window.clearTimeout(engageTimer.current);
      engageTimer.current = null;
    }
    const commit = (next: ComponentId | null) => {
      hotRef.current = next;
      setHotState(next);
    };
    if (id === null || hotRef.current !== null) {
      commit(id);
      return;
    }
    engageTimer.current = window.setTimeout(() => {
      engageTimer.current = null;
      commit(id);
    }, ENGAGE_DELAY_MS);
  }, []);

  const commitTransition = useCallback(
    (next: View) => {
      if (sameView(next, targetView)) return;
      document.documentElement.classList.add("calm-seen");

      if (swapTimer.current !== null) {
        window.clearTimeout(swapTimer.current);
        swapTimer.current = null;
      }

      setTargetView(next);

      const reduced = prefersReducedMotion();
      const withinLibrary = shownView.kind === "liquid-glass" && next.kind === "liquid-glass";

      if (reduced) {
        setShownView(next);
        setViewPhase("idle");
        setContentPhase("idle");
        if (next.kind !== "liquid-glass") setHot(null);
        window.scrollTo(0, 0);
        return;
      }

      if (withinLibrary) {
        const from =
          ORDER.get(targetView.kind === "liquid-glass" ? targetView.id : "overview") ?? 0;
        setContentDir((ORDER.get(next.id) ?? 0) >= from ? 1 : -1);
        setContentPhase("out");
        swapTimer.current = window.setTimeout(() => {
          setShownView(next);
          window.scrollTo(0, 0);
          setContentPhase("in");
          swapTimer.current = window.setTimeout(() => {
            setContentPhase("idle");
            swapTimer.current = null;
          }, CONTENT_IN_MS + 20);
        }, CONTENT_OUT_MS);
        return;
      }

      setHeaderSwaps((shownView.kind === "liquid-glass") !== (next.kind === "liquid-glass"));
      setViewPhase("out");
      swapTimer.current = window.setTimeout(() => {
        if (next.kind !== "liquid-glass") setHot(null);
        setShownView(next);
        window.scrollTo(0, 0);
        setViewPhase("in");
        swapTimer.current = window.setTimeout(() => {
          setViewPhase("idle");
          swapTimer.current = null;
        }, VIEW_IN_MS);
      }, VIEW_OUT_MS);
    },
    [setHot, shownView.kind, targetView],
  );

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRoute(window.location.pathname);
      if (parsed.redirect) {
        window.history.replaceState(null, "", parsed.redirect);
      }
      commitTransition(parsed.view);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [commitTransition]);

  const navigate = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, next: View) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      event.preventDefault();
      const nextHref = hrefOf(next);
      if (window.location.pathname !== nextHref) {
        window.history.pushState(null, "", nextHref);
      }
      commitTransition(next);
    },
    [commitTransition],
  );

  const setBackdrop = useCallback((next: Backdrop) => {
    setBackdropState(next);
    try {
      localStorage.setItem(BACKDROP_KEY, next);
    } catch {
      // storage unavailable
    }
  }, []);

  const setPhoto = useCallback((next: PhotoId) => {
    setPhotoState(next);
    try {
      localStorage.setItem(PHOTO_KEY, next);
    } catch {
      // storage unavailable
    }
  }, []);

  const currentEntry =
    shownView.kind === "liquid-glass"
      ? (ENTRY_BY_ID.get(shownView.id) ?? ENTRY_BY_ID.get("overview")!)
      : null;

  const currentValues = currentEntry
    ? (playground[currentEntry.id] ?? defaultValuesOf(currentEntry))
    : null;

  const changePlayground = useCallback(
    (key: string, value: string) => {
      if (!currentEntry) return;
      setPlayground((prev) => {
        const base = prev[currentEntry.id] ?? defaultValuesOf(currentEntry);
        if (base[key] === value) return prev;
        const next = { ...base, [key]: value };
        if (key === "strength" && value === "strong" && !base.color) next.color = "#007aff";
        if (key === "color" && !value) next.strength = "regular";
        return { ...prev, [currentEntry.id]: next };
      });
    },
    [currentEntry],
  );

  const engaged = shownView.kind === "liquid-glass" && hot !== null;
  const viewClass =
    viewPhase === "out" ? "view-exit" : viewPhase === "in" ? "view-enter" : undefined;

  return (
    <div className="site" data-engaged={engaged ? "" : undefined}>
      {shownView.kind !== "liquid-glass" && (
        <SiteHeader
          view={targetView}
          onNavigate={navigate}
          className={headerSwaps ? viewClass : undefined}
        />
      )}

      {shownView.kind === "home" && (
        <div className={viewClass}>
          <Home onNavigate={navigate} />
        </div>
      )}

      {shownView.kind === "polarity" && (
        <div className={viewClass}>
          <Polarity />
        </div>
      )}

      {shownView.kind === "liquid-glass" && currentEntry && currentValues && (
        <>
          <LibraryRail
            className={viewClass}
            current={targetView.kind === "liquid-glass" ? targetView.id : currentEntry.id}
            hot={hot}
            onHot={setHot}
            onNavigate={navigate}
          />
          <div className={`lib-main-slot ${viewClass ?? ""}`.trim()}>
            <LibraryMain
              key={currentEntry.id}
              entry={currentEntry}
              values={currentValues}
              onChangeValue={changePlayground}
              backdrop={backdrop}
              onBackdrop={setBackdrop}
              photo={photo}
              onPhoto={setPhoto}
              onNavigate={navigate}
              contentPhase={contentPhase}
              contentDir={contentDir}
            />
          </div>
          <ComponentDock
            className={viewClass}
            current={
              targetView.kind === "liquid-glass"
                ? (ENTRY_BY_ID.get(targetView.id) ?? currentEntry)
                : currentEntry
            }
            onNavigate={navigate}
          />
        </>
      )}
    </div>
  );
}
