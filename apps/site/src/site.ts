export type ComponentId =
  | "overview"
  | "surface"
  | "materials"
  | "morph"
  | "page-control"
  | "popover"
  | "action-sheet"
  | "button"
  | "switch"
  | "slider"
  | "segmented"
  | "toolbar"
  | "tab-bar"
  | "menu"
  | "select"
  | "dialog"
  | "callout"
  | "search"
  | "composer";

export type ExampleId = "photos" | "lock-screen" | "music";

export const EXAMPLE_IDS: ReadonlySet<string> = new Set<ExampleId>([
  "photos",
  "lock-screen",
  "music",
]);

export type View =
  | { readonly kind: "home" }
  | { readonly kind: "polarity" }
  | { readonly kind: "examples"; readonly id: ExampleId }
  | { readonly kind: "liquid-glass"; readonly id: ComponentId };

export type Backdrop = "light" | "dark" | "photo";

export type PhotoId = "dunes" | "night" | "tulips" | "surf" | "autumn" | "aurora";

export interface Photo {
  readonly id: PhotoId;
  readonly label: string;
  readonly src: string;
  /** The glass appearance that reads over it: light glass on bright photos, dark on dark. */
  readonly appearance: "light" | "dark";
}

export const PHOTOS: readonly Photo[] = [
  { id: "dunes", label: "Dunes", src: "/photo-day.webp", appearance: "light" },
  { id: "night", label: "Night", src: "/photo-night.webp", appearance: "dark" },
  { id: "tulips", label: "Tulips", src: "/photo-tulips.webp", appearance: "light" },
  { id: "surf", label: "Surf", src: "/photo-surf.webp", appearance: "dark" },
  { id: "autumn", label: "Autumn", src: "/photo-autumn.webp", appearance: "dark" },
  { id: "aurora", label: "Aurora", src: "/photo-aurora.webp", appearance: "dark" },
];

export const PHOTO_BY_ID: ReadonlyMap<PhotoId, Photo> = new Map(PHOTOS.map((p) => [p.id, p]));
export type StageMode = "preview" | "code";

export const COMPONENT_IDS: ReadonlySet<string> = new Set<ComponentId>([
  "overview",
  "surface",
  "materials",
  "morph",
  "page-control",
  "popover",
  "action-sheet",
  "button",
  "switch",
  "slider",
  "segmented",
  "toolbar",
  "tab-bar",
  "menu",
  "select",
  "dialog",
  "callout",
  "search",
  "composer",
]);

export function parseRoute(pathname: string): { readonly view: View; readonly redirect?: string } {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/") return { view: { kind: "home" } };
  if (clean === "/polarity") return { view: { kind: "polarity" } };
  if (clean === "/liquid-glass") return { view: { kind: "liquid-glass", id: "overview" } };
  if (clean === "/liquid-glass/standard-button")
    return { view: { kind: "liquid-glass", id: "button" }, redirect: "/liquid-glass/button" };
  if (clean === "/liquid-glass/examples")
    return {
      view: { kind: "examples", id: "photos" },
      redirect: "/liquid-glass/examples/photos",
    };
  if (clean.startsWith("/liquid-glass/examples/")) {
    const id = clean.slice("/liquid-glass/examples/".length);
    return EXAMPLE_IDS.has(id)
      ? { view: { kind: "examples", id: id as ExampleId } }
      : { view: { kind: "examples", id: "photos" }, redirect: "/liquid-glass/examples/photos" };
  }
  if (clean.startsWith("/liquid-glass/")) {
    const id = clean.slice("/liquid-glass/".length);
    if (COMPONENT_IDS.has(id)) {
      return { view: { kind: "liquid-glass", id: id as ComponentId } };
    }
    return { view: { kind: "liquid-glass", id: "overview" }, redirect: "/liquid-glass" };
  }
  return { view: { kind: "home" } };
}

/** The library's pages share a rail, a dock and the short swap between them. */
export const inLibrary = (view: View): boolean =>
  view.kind === "liquid-glass" || view.kind === "examples";

export function hrefOf(view: View): string {
  switch (view.kind) {
    case "home":
      return "/";
    case "polarity":
      return "/polarity";
    case "examples":
      return `/liquid-glass/examples/${view.id}`;
    case "liquid-glass":
      return view.id === "overview" ? "/liquid-glass" : `/liquid-glass/${view.id}`;
  }
}

export const SITE = {
  name: "moerat",
  /** The intro, with the phrases that throw a burst on hover and link to each project. */
  intro: [
    "I build software for the desktop and the web, and care most about the parts you touch. Right now that's ",
    { burst: "polarity", text: "a Stremio alternative", href: "/polarity" },
    " and ",
    { burst: "glass", text: "a Liquid Glass library", href: "/liquid-glass" },
    " for React.",
  ],
  projects: [
    {
      id: "polarity",
      name: "Polarity",
      note: "a desktop Stremio alternative",
      meta: "v0.25",
      href: "/polarity",
      repo: "https://github.com/unzoid/polarity",
    },
    {
      id: "liquid-glass",
      name: "Liquid Glass",
      note: "glass that refracts the page behind it",
      meta: "beta",
      href: "/liquid-glass",
      repo: "https://github.com/unzoid/liquid-glass",
    },
  ],
  elsewhere: [
    { id: "github", name: "GitHub", note: "@unzoid", href: "https://github.com/unzoid" },
    { id: "twitter", name: "Twitter", note: "@moeratmo", href: "https://x.com/moeratmo" },
    { id: "discord", name: "Discord", note: "@moeratchina", copy: "moeratchina" },
    { id: "email", name: "Email", note: "mo@moerat.dev", href: "mailto:mo@moerat.dev" },
  ],
} as const;

export const POLARITY = {
  version: "v0.25",
  paragraphs: [
    "Polarity is a free, open-source Stremio alternative for Windows, macOS and Linux. It supports the Stremio add-on protocol so you can bring your existing add-ons alongside local files, and ships with no built-in sources.",
    "It syncs progress with Trakt, SIMKL, AniList and MyAnimeList, skips intros and recaps, hosts synchronized watch parties, and includes a TV mode for the couch.",
  ],
  views: [
    {
      id: "home",
      label: "Home",
      src: "/polarity/home.webp",
      alt: "Polarity's home screen, featuring Big Buck Bunny with resume, watchlist and recommendations",
    },
    {
      id: "show",
      label: "Show",
      src: "/polarity/show.webp",
      alt: "A show's detail sheet with season picker, filler and recap badges, source switcher and episode downloads",
    },
    {
      id: "search",
      label: "Search",
      src: "/polarity/search.webp",
      alt: "Polarity's natural-language search with filter pills and matching movies and shows",
    },
    {
      id: "party",
      label: "Party",
      src: "/polarity/party.webp",
      alt: "Watch Party room settings alongside synchronized playback",
    },
    {
      id: "tvmode",
      label: "TV mode",
      src: "/polarity/tvmode.webp",
      alt: "Polarity's couch-friendly TV mode with Continue Watching and Trending Now rows",
    },
  ],
  facts: [
    { label: "Add-ons", value: "Stremio protocol + local files" },
    { label: "Platforms", value: "Windows, macOS, Linux" },
    { label: "Built with", value: "Rust, Tauri, mpv" },
    { label: "Licence", value: "MIT" },
  ],
  links: [
    {
      icon: "globe",
      name: "Website",
      note: "getpolar.app",
      href: "https://getpolar.app",
      handle: true,
    },
    {
      icon: "download",
      name: "Download",
      note: "the latest release",
      href: "https://github.com/unzoid/polarity/releases/latest",
      handle: false,
    },
    {
      icon: "github",
      name: "GitHub",
      note: "github.com/unzoid/polarity",
      href: "https://github.com/unzoid/polarity",
      handle: true,
    },
  ],
} as const;
