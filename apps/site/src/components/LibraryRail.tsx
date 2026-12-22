import { useRef } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import { GROUPS, REGISTRY } from "../demos/registry";
import { EXAMPLES, LIBRARY_TABS } from "../examples/registry";
import { ComponentIcon, ExampleIcon, SocialIcon } from "../icons";
import { enter } from "../motion";
import { hrefOf, SITE } from "../site";
import type { View } from "../site";
import { ThemeToggle } from "./ThemeToggle";

interface LibraryRailProps {
  readonly current: View;
  readonly onNavigate: (event: MouseEvent<HTMLAnchorElement>, view: View) => void;
  readonly className?: string;
}

/** What the rail lists on each of its tabs. */
const LISTS = {
  "liquid-glass": GROUPS.map((group) => ({
    label: group.label,
    items: REGISTRY.filter((entry) => entry.group === group.id).map((entry) => ({
      id: entry.id as string,
      name: entry.name,
      icon: <ComponentIcon id={entry.icon} size={16} />,
      view: { kind: "liquid-glass", id: entry.id } as View,
    })),
  })),
  examples: (
    [
      ["iOS", "phone"],
      ["Web", "pane"],
    ] as const
  ).map(([label, frame]) => ({
    label,
    items: EXAMPLES.filter((example) => example.frame === frame).map((example) => ({
      id: example.id as string,
      name: example.name,
      icon: <ExampleIcon id={example.id} size={16} />,
      view: { kind: "examples", id: example.id } as View,
    })),
  })),
};

export function LibraryRail({ current, onNavigate, className }: LibraryRailProps) {
  const itemRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const tab = current.kind === "examples" ? "examples" : "liquid-glass";
  const groups = LISTS[tab];
  const ordered = groups.flatMap((group) => group.items.map((item) => item.id));
  const currentId = "id" in current ? current.id : null;

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const active = document.activeElement;
    const currentIndex = ordered.findIndex((id) => itemRefs.current.get(id) === active);
    if (currentIndex < 0) return;

    let nextIndex = -1;
    if (event.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % ordered.length;
    } else if (event.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + ordered.length) % ordered.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = ordered.length - 1;
    }

    if (nextIndex >= 0) {
      event.preventDefault();
      const nextId = ordered[nextIndex];
      if (!nextId) return;
      itemRefs.current.get(nextId)?.focus();
    }
  };

  return (
    <nav className={className ? `lib-rail ${className}` : "lib-rail"} aria-label="Liquid Glass">
      <div className="rail-top" data-in="" style={enter(0, 0)}>
        <a className="rail-home" href="/" onClick={(event) => onNavigate(event, { kind: "home" })}>
          {SITE.name}
        </a>
        <ThemeToggle />
      </div>
      <div className="rail-tabs" data-in="" style={enter(60, 0)}>
        {LIBRARY_TABS.map(({ label, view }) => (
          <a
            key={label}
            href={hrefOf(view)}
            aria-current={view.kind === tab ? "true" : undefined}
            onClick={(event) => {
              // The open tab stays where it is; only the other one is somewhere to go.
              if (view.kind === tab) event.preventDefault();
              else onNavigate(event, view);
            }}
          >
            {label}
          </a>
        ))}
      </div>
      <div className="lib-rail-list" key={tab} data-in="" style={enter(120, 0)}>
        {groups.map((group, groupIndex) => (
          <div key={group.label} className="lib-group">
            <h2 className={groupIndex === 0 ? "first" : undefined}>{group.label}</h2>
            {group.items.map((item) => (
              <a
                key={item.id}
                ref={(node) => {
                  if (node) itemRefs.current.set(item.id, node);
                  else itemRefs.current.delete(item.id);
                }}
                onKeyDown={handleKeyDown}
                href={hrefOf(item.view)}
                aria-current={item.id === currentId ? "page" : undefined}
                onClick={(event) => onNavigate(event, item.view)}
              >
                {item.icon}
                <span>{item.name}</span>
              </a>
            ))}
          </div>
        ))}
      </div>
      <a
        className="rail-repo"
        href={SITE.projects[1].repo}
        target="_blank"
        rel="noopener noreferrer"
        data-in=""
        style={enter(160, 0)}
      >
        <SocialIcon id="github" size={16} />
        <span>GitHub</span>
      </a>
    </nav>
  );
}
