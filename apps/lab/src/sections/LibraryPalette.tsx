import { GlassSurface } from "@glass-sdk/liquid-glass/react";
import { useEffect, useId, useRef, useState } from "react";
import { setParam, useSettings } from "../lib/flags";
import "./library-palette.css";

const scopes = ["All", "Library", "Navigate", "Settings", "Actions"] as const;
type Scope = (typeof scopes)[number];
const titles = [
  {
    name: "My Hero Academia",
    subtitle: "Aflevering 9",
    episode: "S1:E9",
    progress: 87,
    cover: "hero",
    art: "HERO",
  },
  {
    name: "Pretty Little Liars",
    subtitle: "Salt Meets Wound",
    episode: "S1:E12",
    progress: 4,
    cover: "liars",
    art: "LIARS",
  },
  {
    name: "Project Hail Mary",
    subtitle: "Resume watching",
    episode: "",
    progress: 5,
    cover: "space",
    art: "HAIL MARY",
  },
  {
    name: "Attack on Titan",
    subtitle: "Resume watching",
    episode: "S1:E3",
    progress: 8,
    cover: "titan",
    art: "TITAN",
  },
  {
    name: "Maxton Hall – Die Welt zwischen uns",
    subtitle: "Onder de radar",
    episode: "S1:E1",
    progress: 31,
    cover: "hall",
    art: "MAXTON HALL",
  },
];
type Title = (typeof titles)[number];
interface Entry {
  name: string;
  subtitle: string;
  scope: Exclude<Scope, "All">;
  group: string;
  media?: Title;
  run: () => void;
}
const glyphs = {
  Library: "M4 5h16v14H4z M10 9l5 3-5 3z",
  Navigate: "M4 12h16m-7-7 7 7-7 7",
  Settings:
    "M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  Actions: "M13 2 4 14h7l-1 8 10-13h-8z",
  Search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6",
};
function Icon({ name }: { name: keyof typeof glyphs }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={glyphs[name]} />
    </svg>
  );
}

export function LibraryPalette({
  onClose,
  sections,
}: {
  onClose: () => void;
  sections: ReadonlyArray<readonly [string, string]>;
}) {
  const settings = useSettings();
  const [scope, setScope] = useState<Scope>("All");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [selected, setSelected] = useState<Title | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    const trigger = document.activeElement;
    input.current?.focus({ preventScroll: true });
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true });
    };
  }, []);
  function filter(next: Scope, value = "") {
    setScope(next);
    setQuery(value);
    setActive(0);
    setSelected(null);
    results.current?.scrollTo(0, 0);
    input.current?.focus({ preventScroll: true });
  }
  function command(
    name: string,
    subtitle: string,
    category: "Settings" | "Actions",
    run: () => void,
  ): Entry {
    return { name, subtitle, scope: category, group: category, run };
  }
  const entries: Entry[] = [
    {
      name: "Search",
      subtitle: "Navigate · Find titles",
      scope: "Navigate",
      group: "Recent",
      run: () => {
        setScope("Library");
        setQuery("");
        setActive(0);
      },
    },
    ...titles.map((media): Entry => ({
      name: media.name,
      subtitle: media.subtitle,
      group: "Continue Watching",
      scope: "Library",
      media,
      run: () => setSelected(media),
    })),
    ...sections.map(([key, name]): Entry => ({
      name,
      subtitle: "Go to section",
      group: "Navigate",
      scope: "Navigate",
      run: () => {
        onClose();
        document.getElementById(key)?.scrollIntoView();
      },
    })),
    command("Light mode", "Appearance", "Settings", () => setParam("theme", "light")),
    command("Dark mode", "Appearance", "Settings", () => setParam("theme", "dark")),
    command("System appearance", "Follow your device", "Settings", () => setParam("theme", null)),
    command("Regular glass", "Material", "Settings", () => setParam("material", null)),
    command("Clear glass", "Material", "Settings", () => setParam("material", "clear")),
    command(
      settings.specular ? "Disable highlights" : "Enable highlights",
      "Specular reflections",
      "Actions",
      () => setParam("specular", !settings.specular),
    ),
    command(
      settings.hud ? "Hide performance stats" : "Show performance stats",
      "Telemetry",
      "Actions",
      () => setParam("hud", !settings.hud),
    ),
    command("Back to top", "Lab", "Actions", () => {
      onClose();
      window.scrollTo(0, 0);
    }),
  ];
  const term = query.trim().toLowerCase();
  const matches = entries.filter(
    (item) =>
      (scope === "All" || item.scope === scope) &&
      [item.name, item.subtitle, item.media?.episode, item.group]
        .join(" ")
        .toLowerCase()
        .includes(term),
  );
  function move(next: number) {
    if (!matches.length) return;
    const index = (next + matches.length) % matches.length;
    setActive(index);
    const list = results.current;
    const row = document.getElementById(id + "-" + index);
    if (list && row) {
      if (index === 0) list.scrollTop = 0;
      else if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
      else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    }
  }
  function close() {
    if (selected) {
      setSelected(null);
      input.current?.focus();
    } else onClose();
  }
  return (
    <GlassSurface
      className="library-palette"
      radius={24}
      floating
      enter
      as="dialog"
      open
      aria-label="Library palette"
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Escape") {
          event.preventDefault();
          close();
        }
        if (selected || event.target !== input.current) return;
        switch (event.key) {
          case "ArrowUp":
          case "ArrowDown":
            event.preventDefault();
            move(active + (event.key === "ArrowUp" ? -1 : 1));
            break;
          case "Enter":
            event.preventDefault();
            matches[active]?.run();
            break;
          case "Tab":
            event.preventDefault();
            filter(
              scopes[
                (scopes.indexOf(scope) + (event.shiftKey ? -1 : 1) + scopes.length) % scopes.length
              ]!,
              query,
            );
            break;
          case "/":
            if (!query) {
              event.preventDefault();
              filter("Library");
            }
            break;
        }
      }}
    >
      <div className="lp-search">
        <Icon name="Search" />
        <input
          ref={input}
          role="combobox"
          aria-expanded={!selected}
          aria-controls={id}
          aria-activedescendant={matches[active] && !selected ? id + "-" + active : undefined}
          aria-label="Search titles and commands"
          placeholder="Search titles, pages, settings, or actions…"
          value={query}
          onChange={(event) => filter(scope, event.currentTarget.value)}
        />
        <button
          type="button"
          onClick={close}
          aria-label={selected ? "Back to results" : "Close palette"}
        >
          <kbd>Esc</kbd>
        </button>
      </div>
      <div className="lp-scopes">
        {scopes.map((option) => (
          <button
            type="button"
            key={option}
            aria-pressed={scope === option}
            onClick={() => filter(option, query)}
          >
            {option}
          </button>
        ))}
      </div>
      <div
        ref={results}
        className="lp-results"
        // A native select cannot contain the covers, shortcuts and progress indicators.
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
        role="listbox"
        aria-label="Results"
        id={id}
        hidden={!!selected}
      >
        {matches.map((item, index) => {
          const { media } = item;
          return (
            <div key={item.group + item.name} role="presentation">
              {matches[index - 1]?.group !== item.group && (
                <div className="lp-heading">{item.group}</div>
              )}
              <button
                type="button"
                tabIndex={-1}
                // Custom options belong to the combobox listbox above.
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
                role="option"
                aria-selected={index === active}
                id={id + "-" + index}
                className="lp-option"
                onPointerMove={(event) => {
                  if (event.pointerType === "mouse") setActive(index);
                }}
                onMouseDown={(event) => event.preventDefault()}
                onClick={item.run}
              >
                {media ? (
                  <Cover media={media} />
                ) : (
                  <Icon name={item.group === "Recent" ? "Search" : item.scope} />
                )}
                <span className="lp-copy">
                  <strong>{item.name}</strong>
                  <span>{item.subtitle}</span>
                  {media && <progress value={media.progress} max={100} aria-label="Watched" />}
                </span>
                {media?.episode && <span className="lp-episode">{media.episode}</span>}
                {item.group === "Recent" && <kbd>/</kbd>}
                {index === active && <kbd aria-hidden="true">↵</kbd>}
              </button>
            </div>
          );
        })}
        {!matches.length && <div className="lp-empty">No results in {scope}</div>}
      </div>
      {selected && (
        <div className="lp-detail">
          <Cover media={selected} />
          <strong>{selected.name}</strong>
          <span>{[selected.episode, selected.subtitle].filter(Boolean).join(" · ")}</span>
          <progress max={100} value={selected.progress} aria-label="Watched" />
          <span>{selected.progress}% watched</span>
          <button type="button" onClick={close}>
            Back to results
          </button>
        </div>
      )}
      <footer>
        {selected ? (
          <>
            <kbd>Esc</kbd> Back
          </>
        ) : (
          <>
            <kbd>↑</kbd>
            <kbd>↓</kbd> Navigate <kbd>Tab</kbd> Scope <kbd>Esc</kbd> Close{" "}
            <span aria-live="polite">
              {matches.length} {matches.length === 1 ? "result" : "results"}
            </span>
          </>
        )}
      </footer>
    </GlassSurface>
  );
}

function Cover({ media }: { media: Title }) {
  return (
    <span aria-hidden="true" className={"lp-cover " + media.cover}>
      {media.art}
    </span>
  );
}
