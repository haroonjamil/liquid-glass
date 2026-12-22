export interface Wallpaper {
  readonly id: string;
  readonly name: string;
  /** Has a layer that stands in front of the clock. */
  readonly depth: boolean;
}

/** Drawn for this example, or cropped from the site's stage photos. */
export const WALLPAPERS: readonly Wallpaper[] = [
  { id: "graphite", name: "Graphite", depth: true },
  { id: "orbit", name: "Orbit", depth: true },
  { id: "aurora", name: "Aurora", depth: true },
  { id: "ember", name: "Ember", depth: true },
  { id: "dunes", name: "Dunes", depth: true },
  { id: "tulips", name: "Tulips", depth: false },
  { id: "lagoon", name: "Lagoon", depth: true },
  { id: "surf", name: "Surf", depth: false },
  { id: "night", name: "Night", depth: true },
  { id: "autumn", name: "Autumn", depth: false },
];

export const wallpaperOf = (id: string, layer?: "front" | "lit") =>
  `/examples/wallpaper/${id}${layer ? `-${layer}` : ""}.webp`;

export interface Card {
  readonly key: number;
  readonly wallpaper: Wallpaper;
  readonly height: number;
  readonly weight: number;
  readonly style: "glass" | "solid";
  /** The solid clock's color. */
  readonly color: string;
}

export const COLORS = [
  "#ffffff",
  "#ffd9a8",
  "#ff9f7a",
  "#ff8fb8",
  "#c7a8ff",
  "#8fc4ff",
  "#8fe3c0",
] as const;

const card = (key: number, id: string, height: number): Card => ({
  key,
  wallpaper: WALLPAPERS.find((wallpaper) => wallpaper.id === id)!,
  height,
  weight: 22,
  style: "glass",
  color: COLORS[0],
});

export const FIRST_CARDS: readonly Card[] = [
  card(0, "graphite", 200),
  card(1, "orbit", 276),
  card(2, "aurora", 232),
  card(3, "ember", 260),
  card(4, "dunes", 268),
  card(5, "tulips", 150),
];

export const newCard = (key: number, wallpaper: Wallpaper): Card => ({
  ...card(key, wallpaper.id, 220),
  wallpaper,
});
