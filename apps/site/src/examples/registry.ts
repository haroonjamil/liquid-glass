import { lazy } from "react";
import type { ComponentType, LazyExoticComponent } from "react";
import type { ComponentId, ExampleId } from "../site";

export interface ExampleAppProps {
  readonly appearance: "light" | "dark";
}

export interface Example {
  readonly id: ExampleId;
  readonly name: string;
  readonly summary: string;
  /** What it is drawn in: an iPhone's screen, or a window as wide as the page. */
  readonly frame: "phone" | "pane";
  /** What to do, and what it shows. */
  readonly tries: readonly (readonly [gesture: string, result: string])[];
  readonly uses: readonly ComponentId[];
  /** Whether the light and dark switch applies. */
  readonly appearances: boolean;
  readonly App: LazyExoticComponent<ComponentType<ExampleAppProps>>;
  /** The same thing as an iPhone app: on a phone, and anywhere else when asked for. */
  readonly phone?: Pick<Example, "summary" | "tries" | "uses" | "App">;
}

export const EXAMPLES: readonly Example[] = [
  {
    id: "photos",
    name: "Photos",
    summary: "The iOS Photos app, rebuilt with the library's components.",
    frame: "phone",
    tries: [
      ["Scroll up", "The tab bar folds away and Years, Months, All rises beside it."],
      ["Open the filter menu", "It grows out of its button. View Options stacks on top."],
      [
        "Tap Select",
        "Two buttons melt together and split again. Drag sideways to sweep over photos.",
      ],
      ["Open a photo", "Swipe to turn the page, throw it down to put it back, double tap to zoom."],
      ["Pinch", "Three, five or nine photos to a row."],
      ["Search", "The button becomes the field."],
    ],
    uses: ["tab-bar", "segmented", "menu", "button", "action-sheet", "surface"],
    appearances: true,
    App: lazy(() => import("./photos/PhotosApp")),
  },
  {
    id: "lock-screen",
    name: "Lock Screen",
    summary: "The iOS wallpaper gallery and lock screen editor.",
    frame: "phone",
    tries: [
      ["Swipe the wallpapers", "Customize and + pick up the light of the card above them."],
      ["Tap a card", "It opens to the full lock screen. Touch and hold to come back."],
      [
        "Tap Customize",
        "Drag the corner of the clock to stretch it, and switch it between glass and solid.",
      ],
      ["Tap +", "Add another wallpaper."],
      ["Push a card up", "The trash appears below it."],
    ],
    uses: ["button", "menu", "slider", "segmented", "surface"],
    appearances: false,
    App: lazy(() => import("./lock/LockScreen")),
  },
  {
    id: "music",
    name: "Music",
    summary:
      "A record collection under a floating player, with music that anyone is free to play. On a phone it is the iOS Music app.",
    frame: "pane",
    tries: [
      [
        "Scroll the records",
        "The player and buttons take the colors of the covers passing under them.",
      ],
      ["Open a record", "Its cover grows out of the shelf, and goes back to its place."],
      [
        "Press play",
        "The window turns to the color of the record. Drag the time to move through the song.",
      ],
      ["Open Sound", "More bass, or slowed with reverb."],
      ["Search", "By record, artist or song."],
    ],
    uses: ["surface", "slider", "popover", "switch", "search", "button"],
    appearances: true,
    App: lazy(() => import("./music/MusicApp")),
    phone: {
      summary:
        "The iOS Music app, with albums of 2025 and 2026. Their covers come from Apple Music. The songs make no sound here.",
      tries: [
        [
          "Open an album",
          "It grows out of its cover. The artwork melts into the page, and the glass takes its color.",
        ],
        ["Drag it to the right", "The page comes along, and goes back to its cover."],
        ["Scroll down", "The tab bar folds away and the player slips in beside it."],
        ["Go to an artist", "Tap the name under an album's title."],
        ["Tap …", "A menu grows out of any song."],
        ["Search", "The button becomes the field."],
      ],
      uses: ["tab-bar", "surface", "toolbar", "menu", "button"],
      App: lazy(() => import("./music/PhoneMusic")),
    },
  },
];

export const EXAMPLE_BY_ID: ReadonlyMap<ExampleId, Example> = new Map(
  EXAMPLES.map((example) => [example.id, example]),
);

export const LIBRARY_TABS = [
  { label: "Components", view: { kind: "liquid-glass", id: "overview" } },
  { label: "Examples", view: { kind: "examples", id: "photos" } },
] as const;
