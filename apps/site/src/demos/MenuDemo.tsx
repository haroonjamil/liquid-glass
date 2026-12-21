import {
  GlassContextMenu,
  GlassContextMenuTrigger,
  GlassMenu,
  GlassMenuActions,
  GlassMenuHeading,
  GlassMenuItem,
  GlassMenuPopup,
  GlassMenuSeparator,
  GlassMenuSubmenu,
  GlassMenuSubmenuPopup,
  GlassMenuSubmenuTrigger,
  GlassMenuTrigger,
} from "@moerat/liquid-glass/react";
import { useState } from "react";
import { MoreIcon } from "../icons";
import type { DemoProps } from "./registry";
import { glassTint } from "./tint";

const symbols = {
  Copy: (
    <>
      <rect x="3" y="6" width="13" height="16" rx="2.4" />
      <path d="M9 6V4a2 2 0 0 1 2-2h5l5 5v9a2 2 0 0 1-2 2h-3M15 2v5h6M10 6v6h6l-6-6" />
    </>
  ),
  Share: (
    <path d="M12 15V2m-4 4 4-4 4 4M8 9H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-2" />
  ),
  Favorite: (
    <path
      fill="currentColor"
      stroke="none"
      d="M12 22S1.6 15.4 1.6 8.6A5.8 5.8 0 0 1 12 4.9a5.8 5.8 0 0 1 10.4 3.7C22.4 15.4 12 22 12 22Z"
    />
  ),
  Sort: <path d="M6.5 21V3l-5 5m5-5 5 5m6-5v18l-5-5m5 5 5-5" />,
  Cut: (
    <>
      <circle cx="4.8" cy="6.8" r="3.1" />
      <circle cx="4.8" cy="17.2" r="3.1" />
      <path d="m7.5 8.3 14.6 9.1L8.7 12m-1.2 3.7 14.6-9.1L13 10.2" />
    </>
  ),
  Paste: (
    <>
      <rect x="3" y="6" width="13" height="16" rx="2" />
      <path d="M9 6V3h3m5 0h3v15h-4M9 6h2l5 5H10V6" />
      <rect x="12" y="1.5" width="5" height="3" rx="1" />
    </>
  ),
  Duplicate: (
    <>
      <rect x="7" y="7" width="14" height="14" rx="2.5" />
      <path d="M7 17H5.5A2.5 2.5 0 0 1 3 14.5v-9A2.5 2.5 0 0 1 5.5 3h9A2.5 2.5 0 0 1 17 5.5V7m-3 3.5v7m-3.5-3.5h7" />
    </>
  ),
  Archive: <path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M2 4h20v4H2zm8 8h4" />,
  Delete: (
    <path d="M3 6h18M9 6V3h6v3m-10 0 1 14a1.8 1.8 0 0 0 2 1.5h8a1.8 1.8 0 0 0 2-1.5l1-14M10 10v8m4-8v8" />
  ),
  Pin: <path d="m12 16 0 6M6 2h12l-3 4v5c3 1 4.5 2.3 4.5 4H4.5c0-1.7 1.5-3 4.5-4V6Z" />,
  Recent: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 5.5V12H7" />
    </>
  ),
};

export function MenuDemo({ values }: DemoProps) {
  const [sort, setSort] = useState("Date");
  const [favorite, setFavorite] = useState(true);
  const [last, select] = useState("");
  const context = values.opens === "context";
  const align = values.align === "start" ? "start" : values.align === "center" ? "center" : "end";
  const material = values.material === "clear" ? "clear" : "regular";
  const tint = glassTint(values);
  const icon = (name: keyof typeof symbols) =>
    values.icons === "off" ? undefined : (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {symbols[name]}
      </svg>
    );
  const popup = (
    <GlassMenuPopup aria-label="Options" align={align} material={material} tint={tint}>
      <GlassMenuHeading>Options</GlassMenuHeading>
      <GlassMenuItem icon={icon("Copy")} onSelect={() => select("Copy")}>
        Copy
      </GlassMenuItem>
      <GlassMenuItem
        icon={icon("Share")}
        subtitle="Send to a contact"
        onSelect={() => select("Share")}
      >
        Share
      </GlassMenuItem>
      <GlassMenuItem
        icon={icon("Favorite")}
        role="menuitemcheckbox"
        checked={favorite}
        onSelect={() => {
          setFavorite(!favorite);
          select(favorite ? "Unfavorited" : "Favorite");
        }}
      >
        Favorite
      </GlassMenuItem>
      <GlassMenuSeparator />
      <GlassMenuSubmenu presentation={values.submenu === "side" ? "side" : "stack"}>
        <GlassMenuSubmenuTrigger icon={icon("Sort")}>Sort By</GlassMenuSubmenuTrigger>
        <GlassMenuSubmenuPopup
          data-fps-submenu=""
          side={align === "end" ? "left" : "right"}
          material={material}
          tint={tint}
        >
          {["Name", "Date", "Size"].map((option) => (
            <GlassMenuItem
              key={option}
              role="menuitemradio"
              checked={sort === option}
              onSelect={() => {
                setSort(option);
                select(option);
              }}
            >
              {option}
            </GlassMenuItem>
          ))}
        </GlassMenuSubmenuPopup>
      </GlassMenuSubmenu>
      <GlassMenuSeparator />
      <GlassMenuActions aria-label="Edit">
        {(["Cut", "Paste", "Duplicate"] as const).map((name) => (
          <GlassMenuItem key={name} icon={icon(name)} onSelect={() => select(name)}>
            {name}
          </GlassMenuItem>
        ))}
      </GlassMenuActions>
      <GlassMenuSeparator />
      <GlassMenuItem icon={icon("Archive")} disabled>
        Archive
      </GlassMenuItem>
      <GlassMenuItem icon={icon("Delete")} destructive onSelect={() => select("Delete")}>
        Delete
      </GlassMenuItem>
      <GlassMenuItem icon={icon("Pin")} closeOnSelect={false} onSelect={() => select("Keep Open")}>
        Keep Open
      </GlassMenuItem>
      <GlassMenuSeparator />
      <GlassMenuItem icon={icon("Recent")} onSelect={() => select("Recent Item")}>
        Recent Item
      </GlassMenuItem>
    </GlassMenuPopup>
  );
  const status = (
    <output className="menu-result" aria-live="polite">
      {last && `Last action: ${last}`}
    </output>
  );
  if (context)
    return (
      <GlassContextMenu>
        <GlassContextMenuTrigger className="demo-context-area" aria-label="More options">
          <span>Right-click or hold for options</span>
          {status}
        </GlassContextMenuTrigger>
        {popup}
      </GlassContextMenu>
    );
  return (
    <div className="demo-menu-stage" data-align={align}>
      {status}
      <GlassMenu>
        <GlassMenuTrigger
          className="menu-more"
          aria-label="More options"
          radius="capsule"
          material={material}
          tint={tint}
        >
          <MoreIcon size={24} />
        </GlassMenuTrigger>
        {popup}
      </GlassMenu>
    </div>
  );
}
