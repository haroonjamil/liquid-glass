import { useRef } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import { GROUPS, REGISTRY } from "../demos/registry";
import { ComponentIcon, SocialIcon } from "../icons";
import { enter } from "../motion";
import { hrefOf, SITE } from "../site";
import type { ComponentId, View } from "../site";
import { ThemeToggle } from "./ThemeToggle";

interface LibraryRailProps {
  readonly current: ComponentId;
  readonly onNavigate: (event: MouseEvent<HTMLAnchorElement>, view: View) => void;
  readonly className?: string;
}

const ORDERED_IDS: readonly ComponentId[] = REGISTRY.map((entry) => entry.id);

export function LibraryRail({ current, onNavigate, className }: LibraryRailProps) {
  const itemRefs = useRef<Map<ComponentId, HTMLAnchorElement>>(new Map());

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const active = document.activeElement;
    const currentIndex = ORDERED_IDS.findIndex((id) => itemRefs.current.get(id) === active);
    if (currentIndex < 0) return;

    let nextIndex = -1;
    if (event.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % ORDERED_IDS.length;
    } else if (event.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + ORDERED_IDS.length) % ORDERED_IDS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = ORDERED_IDS.length - 1;
    }

    if (nextIndex >= 0) {
      event.preventDefault();
      const nextId = ORDERED_IDS[nextIndex];
      if (!nextId) return;
      itemRefs.current.get(nextId)?.focus();
    }
  };

  return (
    <nav className={className ? `lib-rail ${className}` : "lib-rail"} aria-label="Components">
      <div className="rail-top" data-in="" style={enter(0, 0)}>
        <a className="rail-home" href="/" onClick={(event) => onNavigate(event, { kind: "home" })}>
          {SITE.name}
        </a>
        <ThemeToggle />
      </div>
      <div className="lib-rail-list" data-in="" style={enter(120, 0)}>
        {GROUPS.map((group, groupIndex) => {
          const items = REGISTRY.filter((entry) => entry.group === group.id);
          return (
            <div key={group.id} className="lib-group">
              <h2 className={groupIndex === 0 ? "first" : undefined}>{group.label}</h2>
              {items.map((entry) => {
                const isCurrent = entry.id === current;
                const target: View = { kind: "liquid-glass", id: entry.id };
                return (
                  <a
                    key={entry.id}
                    ref={(node) => {
                      if (node) itemRefs.current.set(entry.id, node);
                      else itemRefs.current.delete(entry.id);
                    }}
                    onKeyDown={handleKeyDown}
                    href={hrefOf(target)}
                    aria-current={isCurrent ? "page" : undefined}
                    onClick={(event) => onNavigate(event, target)}
                  >
                    <ComponentIcon id={entry.icon} size={16} />
                    <span>{entry.name}</span>
                  </a>
                );
              })}
            </div>
          );
        })}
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
