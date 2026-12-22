import { useMemo, useState } from "react";
import type { MouseEvent } from "react";
import { PhoneSearch } from "../PhoneSearch";
import { PhotoGlyph } from "../symbols";
import { Grid } from "./Grid";
import { LIBRARY } from "./library";
import type { Item } from "./library";

const RECENTS = ["dunes", "canal", "night"];

interface SearchProps {
  readonly open: boolean;
  readonly compact: boolean;
  readonly leaves: number;
  readonly deleted: ReadonlySet<number>;
  readonly favorites: ReadonlySet<number>;
  readonly onClose: () => void;
  readonly onOpen: (items: readonly Item[], key: number) => void;
}

export function Search({ deleted, favorites, onOpen, ...search }: SearchProps) {
  const [query, setQuery] = useState("");
  const [recents, setRecents] = useState(RECENTS);
  // Each search starts over.
  const [was, setWas] = useState(search.open);
  if (was !== search.open) {
    setWas(search.open);
    if (search.open) setQuery("");
  }

  const found = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const seen = new Set<number>();
    return LIBRARY.filter((item) => {
      if (deleted.has(item.key) || seen.has(item.picture)) return false;
      const month = item.date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
      const text =
        `${item.label} ${item.seconds === null ? "photo" : "video"} ${month}`.toLowerCase();
      if (!words.every((word) => text.includes(word.replace(/s$/, "")))) return false;
      seen.add(item.picture);
      return true;
    });
  }, [deleted, query]);

  const onResult = (event: MouseEvent<HTMLDivElement>) => {
    const cell = (event.target as Element).closest<HTMLElement>("[data-key]");
    if (cell) onOpen(found, Number(cell.dataset.key));
  };

  return (
    <PhoneSearch {...search} placeholder="Search your library" query={query} onQuery={setQuery}>
      {query.trim() ? (
        <div className="ph-results" onClick={onResult}>
          <h3>
            {found.length
              ? `${found.length} ${found.length === 1 ? "Result" : "Results"}`
              : "No Results"}
          </h3>
          {found.length > 0 && <Grid items={found} columns={3} favorites={favorites} />}
        </div>
      ) : (
        recents.length > 0 && (
          <>
            <div className="ph-section-head">
              <h3>Recents</h3>
              <button type="button" className="ph-chip ph-chip-text" onClick={() => setRecents([])}>
                Clear
              </button>
            </div>
            <div className="ph-recents">
              {recents.map((word) => (
                <button key={word} type="button" onClick={() => setQuery(word)}>
                  <PhotoGlyph size={22} />
                  <span>“{word}”</span>
                </button>
              ))}
            </div>
          </>
        )
      )}
    </PhoneSearch>
  );
}
