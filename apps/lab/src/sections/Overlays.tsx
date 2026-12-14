import { GlassHighlight, GlassSurface } from "@glass-sdk/liquid-glass/react";
import { useState } from "react";
import { Section, Stage, Toggle } from "../lib/ui";
import { LibraryPalette } from "./LibraryPalette";

const bubbles = [
  "Every menu, dialog and popover here is glass, drawn from a copy of the page.",
  "Text, images, borders, gradients, shadows and icons all go under it.",
  "Español, 日本語, العربية, and emoji 🫧✨ go through the same text raster.",
  "A longer one, so the conversation fills the stage behind the glass: the quick brown fox jumps over the lazy dog, again and again, while panels open over it.",
  "Short one.",
  "Last one, at the bottom, so a menu near the edge has something to sit on.",
] as const;

const actions = ["Files", "Projects", "Bookmarks", "New page", "New folder", "Settings", "Help"];
const rows = ["Open beside", "Mute", "Rename", "Duplicate", "Archive", "Delete chat"];

/**
 * Overlays the way apps build them: a palette and a context menu that scale in with a CSS
 * animation and scroll their own lists (the glass element is the scroll container).
 */
export function Overlays({
  params,
  sections,
}: {
  params: URLSearchParams;
  sections: ReadonlyArray<readonly [string, string]>;
}) {
  const [palette, setPalette] = useState(
    params.get("open") === "2" ? 2 : params.has("open") ? 1 : 0,
  );
  const [menu, setMenu] = useState(params.has("open") && palette !== 2);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  return (
    <Section
      id="overlays"
      title="Overlays"
      note="Try the simple palette or open Palette 2 to search the sample library and change lab settings."
    >
      <Stage
        className="overlays-stage"
        height={640}
        controls={
          <>
            <Toggle label="Palette" on={palette === 1} onChange={(on) => setPalette(on ? 1 : 0)} />
            <Toggle
              label="Palette 2"
              on={palette === 2}
              onChange={(on) => {
                setPalette(on ? 2 : 0);
                if (on) setMenu(false);
              }}
            />
            <Toggle
              label="Menu"
              on={menu}
              onChange={(on) => {
                setMenu(on);
                if (on && palette === 2) setPalette(0);
              }}
            />
          </>
        }
      >
        <div className="chat">
          {bubbles.map((text, index) => (
            <p key={index} className={index % 2 ? "bubble mine" : "bubble"}>
              {text}
            </p>
          ))}
        </div>
        {menu && (
          <GlassSurface
            className="context-menu"
            radius={16}
            floating
            role="menu"
            aria-label="Conversation"
            onPointerLeave={() => setTarget(null)}
          >
            <GlassHighlight target={target} />
            {rows.map((row) => (
              <button
                key={row}
                type="button"
                role="menuitem"
                className={row.startsWith("Delete") ? "row danger" : "row"}
                onPointerEnter={(event) => setTarget(event.currentTarget)}
                onFocus={(event) => setTarget(event.currentTarget)}
              >
                {row}
              </button>
            ))}
          </GlassSurface>
        )}
        {palette === 2 && <LibraryPalette sections={sections} onClose={() => setPalette(0)} />}
        {palette === 1 && (
          <GlassSurface className="palette" radius={24} floating role="dialog" aria-label="Palette">
            <input className="palette-search" placeholder="Search…" aria-label="Search" />
            <p className="palette-group">Go to</p>
            {actions.map((item) => (
              <button key={item} type="button" className="row">
                {item}
              </button>
            ))}
          </GlassSurface>
        )}
      </Stage>
    </Section>
  );
}
