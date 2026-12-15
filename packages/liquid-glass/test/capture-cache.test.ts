import { afterEach, expect, test } from "vite-plus/test";
import { BitmapStore } from "../src/capture/bitmaps";
import { Frames } from "../src/capture/frames";
import { nonSpaceStops } from "../src/capture/text";

// ---------------------------------------------------------------------------------------------
// nonSpaceStops
// ---------------------------------------------------------------------------------------------

const regexStops = (data: string) => [...data.matchAll(/\S/gu)].map((match) => match.index);

test("non-space offsets match /\\S/gu", () => {
  const samples = [
    "",
    "   ",
    "hello world",
    "  leading and trailing  ",
    "tab\tnew\nline\r\nform\fvert\v",
    "nbsp ideographic　bom﻿line para thin ",
    "emoji 😀 pair 👍🏽 flag 🇳🇱",
    "lone \ud800 high, lone \udc00 low, \ud83d",
    "\u0085 next-line and ᠎ mongolian are not space",
  ];
  for (const sample of samples) expect(nonSpaceStops(sample)).toEqual(regexStops(sample));
});

test("non-space offsets match /\\S/gu over random text", () => {
  const units = [
    0x20, 0x09, 0x0a, 0x0d, 0x0b, 0x0c, 0xa0, 0x1680, 0x2000, 0x200a, 0x200b, 0x2028, 0x202f,
    0x205f, 0x3000, 0xfeff, 0x41, 0x7a, 0xe9, 0x4e2d, 0xd83d, 0xde00, 0xdbff, 0xdc00, 0x00, 0x1f,
    0x85,
  ];
  let seed = 3;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let round = 0; round < 500; round += 1) {
    const length = Math.floor(random() * 40);
    let text = "";
    for (let i = 0; i < length; i += 1)
      text += String.fromCharCode(units[Math.floor(random() * units.length)]!);
    expect(nonSpaceStops(text)).toEqual(regexStops(text));
  }
});

// ---------------------------------------------------------------------------------------------
// BitmapStore
// ---------------------------------------------------------------------------------------------

const bitmap = (width: number, height: number) => {
  const image = { width, height, closed: false, close: () => (image.closed = true) };
  return image;
};
type FakeBitmap = ReturnType<typeof bitmap>;
const asBitmap = (image: FakeBitmap) => image as unknown as ImageBitmap;

test("a drawn bitmap let go of is kept and comes back without a new upload", () => {
  const store = new BitmapStore(() => {});
  const image = bitmap(100, 20);
  const run = store.putSync("t|hello", asBitmap(image));
  store.acquire(run);
  expect(store.take().bitmaps.map((upload) => upload.id)).toEqual([run.bitmap]);
  store.release(run);
  // Nothing to tell the worker: the bitmap stays where it is.
  expect(store.take()).toEqual({ bitmaps: [], transfer: [], releases: [] });
  const again = store.get("t|hello");
  expect(again).toBe(run);
  expect(again?.state).toBe("ready");
  expect(image.closed).toBe(false);
  store.acquire(run);
  expect(store.take()).toEqual({ bitmaps: [], transfer: [], releases: [] });
});

test("drawn bitmaps leave the idle budget before decoded ones", async () => {
  const store = new BitmapStore(() => {});
  // 2048 x 2048 = 4 Mpx each; the idle budget is 8 Mpx.
  const decoded = store.putAsync("img|a", async () => asBitmap(bitmap(2048, 2048)));
  await Promise.resolve();
  await Promise.resolve();
  expect(decoded.state).toBe("ready");
  const first = store.putSync("bg|1", asBitmap(bitmap(2048, 2048)));
  const second = store.putSync("bg|2", asBitmap(bitmap(2048, 2048)));
  for (const resource of [decoded, first, second]) store.acquire(resource);
  store.take();
  store.release(decoded);
  store.release(first);
  store.release(second);
  // Over budget by one: the oldest drawn one goes, the decoded image (older still) stays.
  expect(store.get("bg|1")).toBeUndefined();
  expect(store.take().releases).toEqual([first.bitmap]);
  expect(store.get("img|a")).toBe(decoded);
  expect(store.get("bg|2")).toBe(second);
});

test("decoded bitmaps keep the eviction they had when only they were idle", async () => {
  const store = new BitmapStore(() => {});
  const images = ["a", "b", "c"].map((key) =>
    store.putAsync(`img|${key}`, async () => asBitmap(bitmap(2048, 2048))),
  );
  await Promise.resolve();
  await Promise.resolve();
  for (const resource of images) store.acquire(resource);
  store.take();
  for (const resource of images) store.release(resource);
  expect(store.take().releases).toEqual([images[0]!.bitmap]);
  expect(store.get("img|b")).toBe(images[1]);
});

// ---------------------------------------------------------------------------------------------
// Frames
// ---------------------------------------------------------------------------------------------

const savedScroll = { scrollX: globalThis.scrollX, scrollY: globalThis.scrollY };
afterEach(() => Object.assign(globalThis, savedScroll));

test("movedFrom tells whether deltas() would differ", () => {
  Object.assign(globalThis, { scrollX: 0, scrollY: 100 });
  const frames = new Frames();
  const before = frames.deltas();
  expect(frames.movedFrom(before)).toBe(false);
  Object.assign(globalThis, { scrollY: 140 });
  expect(frames.movedFrom(before)).toBe(true);
  const after = frames.deltas();
  expect(Array.from(after)).toEqual([0, 0, 40, 1, 0, -40]);
  expect(frames.movedFrom(after)).toBe(false);
  expect(frames.movedFrom(new Float32Array(0))).toBe(true);
});
