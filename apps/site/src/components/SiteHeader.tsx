import type { MouseEvent } from "react";
import { enter } from "../motion";
import { SITE } from "../site";
import type { View } from "../site";
import { ThemeToggle } from "./ThemeToggle";

interface SiteHeaderProps {
  readonly view: View;
  readonly onNavigate: (event: MouseEvent<HTMLAnchorElement>, view: View) => void;
  readonly className?: string;
}

export function SiteHeader({ view, onNavigate, className }: SiteHeaderProps) {
  return (
    <header
      className={className ? `site-head ${className}` : "site-head"}
      data-in=""
      style={enter(0, 0)}
    >
      <span className="site-rule" aria-hidden="true" />
      <a
        className="site-name"
        href="/"
        aria-current={view.kind === "home" ? "page" : undefined}
        onClick={(event) => onNavigate(event, { kind: "home" })}
      >
        {SITE.name}
      </a>
      <ThemeToggle />
    </header>
  );
}
