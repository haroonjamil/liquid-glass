import { memo } from "react";
import { CheckGlyph, HeartFillGlyph } from "../symbols";
import { clockOf, thumbOf } from "./library";
import type { Item } from "./library";

interface GridProps {
  readonly items: readonly Item[];
  readonly columns: number;
  /** Whole photos on a square, instead of photos that fill it. */
  readonly whole?: boolean;
  readonly favorites: ReadonlySet<number>;
  /** Null when not selecting. */
  readonly selected?: ReadonlySet<number> | null;
  /** The photo that is open: its place in the grid stays empty until it returns. */
  readonly open?: number | null;
  /** Start on a part-filled row, so the newest photo ends the last one. */
  readonly endAligned?: boolean;
}

/** The photo grid. Clicks are handled by the page around it, which finds `data-key`. */
export const Grid = memo(function Grid({
  items,
  columns,
  whole = false,
  favorites,
  selected = null,
  open = null,
  endAligned = false,
}: GridProps) {
  const lead = endAligned ? (columns - (items.length % columns)) % columns : 0;
  return (
    <div
      className="ph-grid"
      data-whole={whole ? "" : undefined}
      data-columns={columns}
      style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}
    >
      {items.map((item, i) => {
        const chosen = selected?.has(item.key) ?? false;
        return (
          <button
            key={item.key}
            type="button"
            className="ph-cell"
            data-key={item.key}
            data-open={open === item.key ? "" : undefined}
            data-chosen={chosen ? "" : undefined}
            aria-pressed={selected ? chosen : undefined}
            aria-label={`${item.seconds === null ? "Photo" : "Video"}, ${item.label}`}
            style={{
              backgroundColor: whole ? undefined : item.color,
              gridColumnStart: i === 0 && lead ? lead + 1 : undefined,
            }}
          >
            <img
              src={thumbOf(item.picture)}
              alt=""
              loading="lazy"
              decoding="async"
              draggable={false}
            />
            {columns < 7 && item.seconds !== null && (
              <span className="ph-time">{clockOf(item.seconds)}</span>
            )}
            {columns < 7 && favorites.has(item.key) && (
              <span className="ph-heart">
                <HeartFillGlyph size={13} />
              </span>
            )}
            {chosen && (
              <span className="ph-check">
                <CheckGlyph size={13} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
});
