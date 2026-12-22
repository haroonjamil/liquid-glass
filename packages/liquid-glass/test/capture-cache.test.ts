import { afterEach, expect, test } from "vite-plus/test";
import { BitmapStore } from "../src/capture/bitmaps";
import { Frames } from "../src/capture/frames";
import { Ledger } from "../src/capture/ledger";
import {
  drawTextSheet,
  layoutRun,
  nonSpaceStops,
  type Run,
  type TextStyle,
} from "../src/capture/text";
import type { BoxDraft, ElementRecord } from "../src/capture/types";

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
      text += String.fromCharCode(units[Math.floor(random() * units.length)]);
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
  expect(store.take().releases).toEqual([images[0].bitmap]);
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

// ---------------------------------------------------------------------------------------------
// Ledger non-structural commit fast path
// ---------------------------------------------------------------------------------------------

const boxDraft = (key: number, x: number): BoxDraft => ({
  kind: "box",
  key,
  owner: 0,
  order: Number.NaN,
  scroller: 0,
  clip: 0,
  opacity: 1,
  rect: { x, y: 0, width: 10, height: 10 },
  radii: [0, 0, 0, 0],
  fill: [1, 0, 0, 1],
  border: [0, 0, 0, 0],
  borderColor: [0, 0, 0, 0],
  shadows: [],
});

const rootRecord = (drafts: BoxDraft[]): ElementRecord =>
  ({
    kind: "element",
    el: {} as Element,
    parent: null,
    input: {} as ElementRecord["input"],
    state: "drawn",
    rect: { x: 0, y: 0, width: 100, height: 100 },
    boxScroller: 0,
    drafts,
    children: [],
    layered: false,
    context: true,
    z: 0,
    top: false,
    fixed: false,
    scroller: 0,
    clip: 0,
    value: null,
  }) as ElementRecord;

test("Ledger preserves paint order without walking the tree on non-structural updates", () => {
  const ledger = new Ledger(new BitmapStore(() => {}));
  const a1 = boxDraft(1, 0);
  const b1 = boxDraft(2, 20);
  const root = rootRecord([a1, b1]);
  ledger.adopt(a1);
  ledger.adopt(b1);
  ledger.commit(root);
  const initial = ledger.take().upsert;
  expect(initial.map((item) => item.key)).toEqual([1, 2]);
  const [orderA, orderB] = initial.map((item) => item.order);
  expect(orderA).toBeLessThan(orderB!);

  // Non-structural replacement: same key, updated geometry, root has a getter that throws if walked.
  const a2 = boxDraft(1, 5);
  ledger.retire(a1);
  ledger.adopt(a2);
  const guard = new Proxy(root, {
    get(target, prop) {
      if (prop === "children") throw new Error("should not walk paintSequence");
      return Reflect.get(target, prop);
    },
  });
  ledger.commit(guard);
  const patch = ledger.take();
  expect(patch.remove).toEqual([]);
  expect(patch.upsert).toHaveLength(1);
  expect(patch.upsert[0]?.order).toBe(orderA);
  expect(patch.upsert[0]?.rect.x).toBe(5);
});

// ---------------------------------------------------------------------------------------------
// Text sheet batching
// ---------------------------------------------------------------------------------------------

const textStyle = (overrides: Partial<TextStyle> = {}): TextStyle => {
  const style: TextStyle = {
    font: "normal 400 16px sans-serif",
    size: 16,
    color: "rgb(0, 0, 0)",
    direction: "ltr",
    letterSpacing: 0,
    wordSpacing: 0,
    justify: false,
    align: "left",
    whiteSpace: "normal",
    transform: "none",
    stretch: "normal",
    caps: "normal",
    kerning: "auto",
    shadows: [],
    decorations: [],
    tabSize: 8,
    key: "base",
    ...overrides,
  };
  return style;
};

test("drawTextSheet sorts by style, resets stretch/caps, and clips shadowed cells", () => {
  const savedOffscreen = globalThis.OffscreenCanvas;
  const fontSets: string[] = [];
  const draws: Array<{ text: string; stretch: string; caps: string; clipped: boolean }> = [];

  class FakeOffscreenCanvas {
    width: number;
    height: number;
    private fontValue = "";
    private stretchValue = "normal";
    private capsValue = "normal";
    private clipped = false;
    private savedClip: boolean[] = [];

    constructor(width: number, height: number) {
      this.width = width;
      this.height = height;
    }

    getContext() {
      const self = this;
      return {
        get font() {
          return self.fontValue;
        },
        set font(value: string) {
          self.fontValue = value;
          fontSets.push(value);
        },
        get fontStretch() {
          return self.stretchValue;
        },
        set fontStretch(value: string) {
          self.stretchValue = value;
        },
        get fontVariantCaps() {
          return self.capsValue;
        },
        set fontVariantCaps(value: string) {
          self.capsValue = value;
        },
        fontKerning: "auto",
        letterSpacing: "0px",
        wordSpacing: "0px",
        textBaseline: "alphabetic",
        direction: "ltr",
        textAlign: "start",
        fillStyle: "",
        shadowColor: "transparent",
        shadowBlur: 0,
        shadowOffsetX: 0,
        shadowOffsetY: 0,
        save() {
          self.savedClip.push(self.clipped);
        },
        restore() {
          self.clipped = self.savedClip.pop() ?? false;
        },
        setTransform() {},
        beginPath() {},
        rect() {},
        clip() {
          self.clipped = true;
        },
        fillText(text: string) {
          if (this.shadowColor !== "transparent") return;
          draws.push({
            text,
            stretch: self.stretchValue,
            caps: self.capsValue,
            clipped: self.clipped,
          });
        },
        fillRect() {},
        measureText: (text: string) => ({
          width: text.length * 8,
          fontBoundingBoxAscent: 12,
          fontBoundingBoxDescent: 4,
          actualBoundingBoxAscent: 8,
        }),
      };
    }

    transferToImageBitmap() {
      return bitmap(this.width, this.height);
    }
  }

  Object.assign(globalThis, { OffscreenCanvas: FakeOffscreenCanvas });
  try {
    const condensed = textStyle({
      font: "normal 400 16px Condensed",
      stretch: "condensed",
      caps: "all-small-caps",
      key: "a-condensed",
    });
    const normal = textStyle({
      font: "normal 400 16px Normal",
      key: "b-normal",
    });
    const shadowed = textStyle({
      font: "normal 400 16px Shadow",
      shadows: [[0, 2, 4, "rgba(0,0,0,0.5)"]],
      key: "c-shadow",
    });
    const makeRun = (text: string, style: TextStyle): Run => ({
      text,
      style,
      box: { x: 0, y: 0, width: 40, height: 18 },
      zoom: 1,
      dpr: 1,
      fill: false,
    });
    const entries = [
      makeRun("n1", normal),
      makeRun("c1", condensed),
      makeRun("n2", normal),
      makeRun("s1", shadowed),
    ].map((run, i) => ({ run, layout: layoutRun(run)!, x: i * 60, y: 0 }));

    fontSets.length = 0;
    const sheet = drawTextSheet(entries, 240, 32);
    expect(sheet).not.toBeNull();
    // Same style ("b-normal") should be grouped so its font is set only once.
    expect(fontSets.filter((f) => f === normal.font)).toHaveLength(1);
    const n1 = draws.find((d) => d.text === "n1");
    const n2 = draws.find((d) => d.text === "n2");
    const c1 = draws.find((d) => d.text === "c1");
    const s1 = draws.find((d) => d.text === "s1");
    expect(c1).toEqual({
      text: "c1",
      stretch: "condensed",
      caps: "all-small-caps",
      clipped: false,
    });
    expect(n1).toEqual({ text: "n1", stretch: "normal", caps: "normal", clipped: false });
    expect(n2).toEqual({ text: "n2", stretch: "normal", caps: "normal", clipped: false });
    expect(s1?.clipped).toBe(true);
  } finally {
    Object.assign(globalThis, { OffscreenCanvas: savedOffscreen });
  }
});
