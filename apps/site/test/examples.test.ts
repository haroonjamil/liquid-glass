import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vite-plus/test";
import { ENTRY_BY_ID } from "../src/demos/registry";
import { clockFace, CLOCK } from "../src/examples/lock/clock";
import { WALLPAPERS } from "../src/examples/lock/wallpapers";
import {
  ALBUMS,
  FEATURED,
  LIBRARY,
  MEMORIES,
  PETS,
  periodsOf,
  rangeOf,
} from "../src/examples/photos/library";
import { ALBUMS as RECORDS, fileOf, find, lengthOf, SONGS } from "../src/examples/music/albums";
import { artistOf, isDark, lookUp, RELEASES, tunesOf } from "../src/examples/music/charts";
import { EXAMPLES } from "../src/examples/registry";
import { project, rubber, springCss } from "../src/examples/spring";
import { EXAMPLE_IDS, hrefOf, inLibrary, parseRoute } from "../src/site";

const asset = (path: string) =>
  existsSync(fileURLToPath(new URL(`../public/examples/${path}`, import.meta.url)));

test("every example has a page, and the bare address opens the first", () => {
  expect(EXAMPLES.map((example) => example.id)).toEqual([...EXAMPLE_IDS]);
  for (const { id, uses } of EXAMPLES) {
    const view = { kind: "examples", id } as const;
    expect(parseRoute(hrefOf(view))).toEqual({ view });
    expect(inLibrary(view)).toBe(true);
    for (const component of uses) expect(ENTRY_BY_ID.has(component)).toBe(true);
  }
  for (const path of ["/liquid-glass/examples", "/liquid-glass/examples/nothing"])
    expect(parseRoute(path).redirect).toBe("/liquid-glass/examples/photos");
});

test("the photo library runs from old to new, with a file for every picture", () => {
  for (const [i, item] of LIBRARY.entries()) {
    if (i) expect(item.date.getTime()).toBeGreaterThanOrEqual(LIBRARY[i - 1]!.date.getTime());
    expect(item.date.getHours()).toBeGreaterThanOrEqual(8);
    expect(item.date.getHours()).toBeLessThan(21);
  }
  for (const picture of new Set(LIBRARY.map((item) => item.picture))) {
    expect(asset(`thumb/${picture}.webp`)).toBe(true);
    expect(asset(`full/${picture}.webp`)).toBe(true);
  }
  for (const album of [...MEMORIES, ...ALBUMS, ...PETS, ...FEATURED])
    expect(album.items.length, album.title).toBeGreaterThan(0);
});

test("months and years cover every photo once", () => {
  for (const by of ["months", "years"] as const) {
    const periods = periodsOf(LIBRARY, by);
    expect(new Set(periods.map((period) => period.id)).size).toBe(periods.length);
    expect(periods.at(-1)!.last).toBe(LIBRARY.at(-1));
  }
  expect(rangeOf(new Date(2026, 4, 11), new Date(2026, 9, 17))).toBe("May 11 – Oct 17, 2026");
  expect(rangeOf(new Date(2026, 4, 11), new Date(2026, 4, 17))).toBe("May 11 – 17, 2026");
});

test("every wallpaper has its files", () => {
  for (const { id } of WALLPAPERS) {
    expect(asset(`wallpaper/${id}.webp`), id).toBe(true);
    expect(asset(`wallpaper/${id}-lit.webp`), id).toBe(true);
  }
});

test("the clock stays centred and inside its room, however wide the time", () => {
  for (const time of ["1:11", "3:15", "10:08", "12:59", "20:48"])
    for (const height of [CLOCK.min, CLOCK.max])
      for (const weight of [12, 28]) {
        const face = clockFace(time, 196.5, 120, height, weight, 331);
        expect(face.width).toBeLessThanOrEqual(331.01);
        expect(face.left + face.width / 2).toBeCloseTo(196.5, 5);
        expect(face.outer).not.toMatch(/NaN|undefined/);
        expect(face.inner).not.toMatch(/NaN|undefined/);
        expect(face.dots).toHaveLength(2);
      }
});

test("stretching the clock keeps its width", () => {
  const short = clockFace("9:41", 196.5, 120, CLOCK.min, 20, 331);
  const tall = clockFace("9:41", 196.5, 120, CLOCK.max, 20, 331);
  expect(tall.width).toBe(short.width);
  expect(tall.outer).not.toBe(short.outer);
});

test("a flick coasts on, and a drag past the end gives less and less", () => {
  expect(project(1000, 0.99)).toBeCloseTo(99);
  expect(rubber(40, 400)).toBeLessThan(40);
  expect(rubber(80, 400) - rubber(40, 400)).toBeLessThan(rubber(40, 400));
  expect(rubber(-40, 400)).toBeCloseTo(-rubber(40, 400));
  expect(springCss({ damping: 0.8, response: 0.4 }).easing).toMatch(/^linear\(0\.0000,.*,1\)$/);
});

test("every song in the Music example has its file, and a credit", () => {
  const credits = readFileSync(
    fileURLToPath(new URL("../public/examples/music/CREDITS.md", import.meta.url)),
    "utf8",
  );
  expect(new Set(SONGS.map(({ song }) => song.id)).size).toBe(SONGS.length);
  for (const { song } of SONGS) {
    expect(fileOf(song)).toBe(`/examples/music/${song.id}.m4a`);
    expect(asset(`music/${song.id}.m4a`), song.id).toBe(true);
    expect(credits).toContain(`\`${song.id}.m4a\``);
  }
  for (const { picture, source } of RECORDS) {
    expect(asset(`full/${picture}.webp`)).toBe(true);
    expect(asset(`thumb/${picture}.webp`)).toBe(true);
    expect(source).toMatch(/^https:/);
  }
  expect(find("  duck ").map((album) => album.id)).toEqual(["duck"]);
  expect(find("nothing like this")).toEqual([]);
  expect(lengthOf(125.9)).toBe("2:05");
});

test("every album of the phone's Music app can be drawn, played and found", () => {
  for (const release of RELEASES) {
    expect(release.year, release.title).toBeGreaterThanOrEqual(2025);
    expect(release.genre).toBeTruthy();
    expect(artistOf(release.artistId)?.songs.length, release.title).toBeGreaterThan(0);
    for (const { color } of [release.cover, release.tall ?? release.cover])
      expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    for (const tune of tunesOf(release)) expect(tune.seconds).toBeGreaterThan(0);
  }
  expect(isDark("#133b2b")).toBe(true);
  expect(isDark("#f2d8ab")).toBe(false);
  expect(lookUp("rosalia lux").releases.map((release) => release.title)).toEqual(["LUX"]);
  expect(lookUp("im the problem").releases).toHaveLength(1);
  expect(lookUp(" ")).toEqual({ artists: [], releases: [], tunes: [] });
});
