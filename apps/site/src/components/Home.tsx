import { preloadGlassEngine } from "@moerat/liquid-glass/react";
import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { SITE } from "../site";
import type { View } from "../site";
import { REGISTRY } from "../demos/registry";
import { ComponentIcon, SocialIcon } from "../icons";
import { enter } from "../motion";
import { useBurst } from "./Burst";
import type { BurstSet } from "./Burst";
import { GustIntro } from "./GustIntro";

interface HomeProps {
  readonly onNavigate: (event: MouseEvent<HTMLAnchorElement>, view: View) => void;
}

const CLOCK_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatClock(date: Date): string {
  const parts = CLOCK_FORMATTER.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("weekday")} ${pick("day")} ${pick("month")}, ${pick("hour")}:${pick("minute")}`;
}

const THUMBS = ["home", "show", "search", "party", "tvmode"] as const;

// Polarity's app icon leads the fan, with its five screens arranged around it.
const POLARITY_BURST: BurstSet = {
  caption: "Polarity, v0.25",
  items: [
    {
      key: "icon",
      x: 0,
      y: -76,
      rotate: -4,
      node: (
        <img
          className="burst-icon"
          src="/polarity/icon.webp"
          alt=""
          width={46}
          height={46}
          draggable={false}
        />
      ),
    },
    ...[
      { x: 0, y: -148, rotate: 2 },
      { x: -92, y: -104, rotate: -7 },
      { x: 94, y: -108, rotate: 8 },
      { x: -54, y: -190, rotate: -3 },
      { x: 60, y: -192, rotate: 5 },
    ].map((spot, index) => ({
      ...spot,
      key: THUMBS[index]!,
      node: (
        <img
          className="burst-thumb"
          src={`/polarity/thumbs/${THUMBS[index]}.webp`}
          alt=""
          draggable={false}
        />
      ),
    })),
  ],
};

const GLASS_PICKS = ["switch", "slider", "menu", "tab-bar", "toolbar", "callout"] as const;

// A handful of the library's components as chips, in a looser arc.
const GLASS_BURST: BurstSet = {
  caption: `${REGISTRY.length} components`,
  items: [
    { x: -4, y: -88, rotate: -2 },
    { x: -96, y: -68, rotate: -6 },
    { x: 90, y: -72, rotate: 5 },
    { x: -62, y: -126, rotate: 4 },
    { x: 66, y: -130, rotate: -4 },
    { x: 2, y: -166, rotate: 3 },
  ].map((spot, index) => {
    const entry = REGISTRY.find((item) => item.id === GLASS_PICKS[index])!;
    return {
      ...spot,
      key: entry.id,
      node: (
        <span className="burst-chip">
          <ComponentIcon id={entry.icon} size={14} />
          {entry.name}
        </span>
      ),
    };
  }),
};

const BURSTS: Record<string, BurstSet> = { polarity: POLARITY_BURST, glass: GLASS_BURST };

function preloadThumbs() {
  const icon = new Image();
  icon.src = "/polarity/icon.webp";
  for (const name of THUMBS) {
    const img = new Image();
    img.src = `/polarity/thumbs/${name}.webp`;
  }
}

export function Home({ onNavigate }: HomeProps) {
  const introRef = useRef<HTMLParagraphElement>(null);
  const { triggerProps, hide, layer } = useBurst(introRef);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimer = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setTimeout(preloadThumbs, 600);
    return () => {
      window.clearTimeout(id);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const copyHandle = (id: string, value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedId(id);
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => {
      copyTimer.current = null;
      setCopiedId(null);
    }, 1600);
  };

  const [clock, setClock] = useState<{ readonly text: string; readonly iso: string } | null>(null);

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setClock({ text: formatClock(now), iso: now.toISOString() });
    };
    update();

    let intervalId: number | null = null;
    const now = new Date();
    const delay = (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 50;
    const timeoutId = window.setTimeout(() => {
      update();
      intervalId = window.setInterval(update, 60_000);
    }, delay);

    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, []);

  return (
    <main className="home">
      <GustIntro />
      <p ref={introRef} className="home-intro" data-in="" style={enter(80, 10)}>
        {SITE.intro.map((part) => {
          if (typeof part === "string") return part;
          const target: View =
            part.burst === "polarity"
              ? { kind: "polarity" }
              : { kind: "liquid-glass", id: "overview" };
          const burst = triggerProps(BURSTS[part.burst]!);
          return (
            <a
              key={part.burst}
              href={part.href}
              className="burst-trigger"
              {...burst}
              onPointerEnter={(event) => {
                burst.onPointerEnter(event);
                if (part.burst === "glass") preloadGlassEngine();
              }}
              onClick={(event) => {
                hide();
                onNavigate(event, target);
              }}
            >
              {part.text}
            </a>
          );
        })}
        {layer}
      </p>

      <div className="home-sections">
        <section className="rows" data-in="" style={enter(200, 6)}>
          <h2>Projects</h2>
          <ul>
            {SITE.projects.map((project) => {
              const target: View =
                project.id === "polarity"
                  ? { kind: "polarity" }
                  : { kind: "liquid-glass", id: "overview" };
              return (
                <li key={project.id} className="row">
                  <a
                    href={project.href}
                    onPointerEnter={
                      project.id === "liquid-glass" ? () => preloadGlassEngine() : undefined
                    }
                    onClick={(event) => onNavigate(event, target)}
                  >
                    <span className="name">{project.name}</span>
                    <span className="comma">, </span>
                    <span className="note">{project.note}</span>
                  </a>
                  <span className="row-meta">
                    <a
                      className="repo-link"
                      href={project.repo}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${project.name} repository on GitHub`}
                      title={project.repo.replace(/^https?:\/\//, "")}
                    >
                      <SocialIcon id="github" size={14} className="social-icon" />
                    </a>
                    <span className="when">{project.meta}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rows" data-in="" style={enter(290, 4)}>
          <h2>Elsewhere</h2>
          <ul>
            {SITE.elsewhere.map((item) => {
              if ("copy" in item) {
                const copied = copiedId === item.id;
                return (
                  <li key={item.id} className="row">
                    <button
                      type="button"
                      className="row-btn"
                      onClick={() => copyHandle(item.id, item.copy)}
                      title={`Copy ${item.copy}`}
                    >
                      <SocialIcon id={item.id} size={14} className="social-icon" />
                      <span className="name">{item.name}</span>
                      <span className="comma">, </span>
                      <span className="note" data-handle="">
                        {copied ? "copied" : item.note}
                      </span>
                    </button>
                  </li>
                );
              }
              const external = item.href.startsWith("http");
              return (
                <li key={item.id} className="row">
                  <a
                    className="row-social"
                    href={item.href}
                    target={external ? "_blank" : undefined}
                    rel={external ? "noopener noreferrer" : undefined}
                  >
                    <SocialIcon id={item.id} size={14} className="social-icon" />
                    <span className="name">{item.name}</span>
                    <span className="comma">, </span>
                    <span className="note" data-handle="">
                      {item.note}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <footer className="home-foot" data-in="" style={enter(360, 0)}>
        <time className="home-clock" dateTime={clock?.iso} data-on={clock ? "" : undefined}>
          {clock?.text ?? "\u00a0"}
        </time>
      </footer>
    </main>
  );
}
