import { expect, test } from "vite-plus/test";
import {
  createGlide,
  glide as config,
  glideAnimationId,
  inlineGlide,
} from "../src/scene/ios/glide";

interface Played {
  keyframes: Keyframe[];
  duration: number;
  fill: string;
  id: string;
  startTime: number;
  cancelled: boolean;
}

/** An element that records the animations it is handed. */
function element() {
  const played: Played[] = [];
  const node = {
    style: { transform: "", opacity: "" },
    isConnected: true,
    played,
    animate(keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      const animation: Played & { cancel(): void } = {
        keyframes,
        duration: Number(options.duration),
        fill: options.fill ?? "none",
        id: options.id ?? "",
        startTime: NaN,
        cancelled: false,
        cancel() {
          animation.cancelled = true;
        },
      };
      played.push(animation);
      return animation;
    },
  };
  return node;
}

type FakeElement = ReturnType<typeof element>;
const dom = (node: FakeElement) => node as unknown as HTMLElement;

/** A page whose rendering updates come every `frameMs`, with the document timeline on its clock. */
function page(frameMs = 1000 / 60) {
  let now = 1000;
  let queued: FrameRequestCallback[] = [];
  const view = {
    document: {
      timeline: {
        get currentTime() {
          return now;
        },
      },
    },
    requestAnimationFrame(callback: FrameRequestCallback) {
      queued.push(callback);
      return queued.length;
    },
    cancelAnimationFrame() {
      queued = [];
    },
  };
  return {
    view: view as unknown as Window,
    get now() {
      return now;
    },
    get pending() {
      return queued.length;
    },
    /** One rendering update, `frameMs` after the last. */
    frame() {
      now += frameMs;
      const due = queued;
      queued = [];
      for (const callback of due) callback(now);
    },
  };
}

const x = (value: number) => `translate(${value}px,0px)`;
const xOf = (transform: unknown) => Number(/translate\((-?[\d.]+)px/.exec(String(transform))![1]);

/** What an animation shows at a time on the document timeline, as the compositor would. */
function shownAt(animation: Played, time: number): number {
  const local = Math.min(Math.max(time - animation.startTime, 0), animation.duration);
  const offset = local / animation.duration;
  const frames = animation.keyframes;
  for (let i = 1; i < frames.length; i += 1) {
    const a = frames[i - 1]!;
    const b = frames[i]!;
    const from = a.offset ?? 0;
    const to = b.offset ?? 1;
    if (offset > to) continue;
    const t = (offset - from) / (to - from);
    return xOf(a.transform) + (xOf(b.transform) - xOf(a.transform)) * t;
  }
  return xOf(frames.at(-1)!.transform);
}

/** Ticks at 120 Hz moving 1 px each, with a rendering update after every second one. */
function run(ticks: number, display = page()) {
  const glide = createGlide(display.view);
  const node = element();
  const tick = config.tickMs;
  const start = display.now;
  for (let i = 0; i < ticks; i += 1) {
    glide.set(dom(node), { transform: x(i) }, start + i * tick);
    if (i % 2 === 1) display.frame();
  }
  return { glide, node, display, start };
}

test("without playback a style is written inline and nothing more", () => {
  const node = element();
  inlineGlide.set(dom(node), { transform: x(3), opacity: "0.5" }, 0);
  expect(node.style).toEqual({ transform: x(3), opacity: "0.5" });
  expect(node.played).toEqual([]);
  expect(inlineGlide.lead).toBe(0);
});

test("the inline style is the newest value on every tick", () => {
  const { node } = run(7);
  expect(node.style.transform).toBe(x(6));
});

test("each rendering update hands the compositor the samples, a constant time late", () => {
  const { node, start } = run(12);
  expect(node.played.length).toBeGreaterThan(3);
  for (const animation of node.played) {
    expect(animation.id).toBe(glideAnimationId);
    expect(animation.fill).toBe("backwards");
    const first = xOf(animation.keyframes[0]!.transform);
    const last = xOf(animation.keyframes.at(-1)!.transform);
    // The sample of tick i (i px) belongs to time start + i ticks, and shows `latencyMs` later.
    expect(animation.startTime).toBeCloseTo(start + first * config.tickMs + config.latencyMs);
    expect(animation.duration).toBeCloseTo((last - first) * config.tickMs);
    expect(animation.keyframes[0]!.offset).toBe(0);
    expect(animation.keyframes.at(-1)!.offset).toBe(1);
  }
});

test("playback shows every tick's value between two rendering updates", () => {
  const { node, start } = run(16);
  const tick = config.tickMs;
  // The animation handed over at a rendering update shows until the next one's takes over.
  for (let tickIndex = 6; tickIndex < 12; tickIndex += 1) {
    const time = start + tickIndex * tick + config.latencyMs;
    // Handed over at the last rendering update before `time`: updates follow every second tick.
    const update = Math.floor((time - start) / (2 * tick) + 1e-6) - 1;
    expect(shownAt(node.played[update]!, time)).toBeCloseTo(tickIndex);
  }
});

test("an animation and its successor agree wherever both play", () => {
  const { node } = run(16);
  for (let i = 1; i < node.played.length; i += 1) {
    const before = node.played[i - 1]!;
    const after = node.played[i]!;
    expect(before.cancelled).toBe(true);
    const from = after.startTime;
    const to = before.startTime + before.duration;
    for (let time = from; time <= to; time += 1)
      expect(shownAt(after, time)).toBeCloseTo(shownAt(before, time));
  }
});

test("once everything written has shown, the track and its frames stop", () => {
  const { node, display } = run(8);
  const made = node.played.length;
  for (let i = 0; i < 6; i += 1) display.frame();
  expect(node.played.length).toBe(made);
  expect(display.pending).toBe(0);
  // The last animation plays out: the inline style under it is the same value.
  expect(node.played.at(-1)!.cancelled).toBe(false);
});

test("a value held and then moved stays put until the tick before the move", () => {
  const display = page();
  const glide = createGlide(display.view);
  const node = element();
  const start = display.now;
  glide.set(dom(node), { transform: x(0) }, start);
  display.frame();
  // 40 ms later it moves 8 px in one tick.
  glide.set(dom(node), { transform: x(8) }, start + 40);
  display.frame();
  const animation = node.played.at(-1)!;
  const late = config.latencyMs;
  expect(shownAt(animation, start + 40 - config.tickMs + late)).toBeCloseTo(0);
  expect(shownAt(animation, start + 40 - config.tickMs / 2 + late)).toBeCloseTo(4);
  expect(shownAt(animation, start + 40 + late)).toBeCloseTo(8);
});

test("a cleared style plays back as no transform and full opacity", () => {
  const display = page();
  const glide = createGlide(display.view);
  const node = element();
  glide.set(dom(node), { transform: "scale(0.9)", opacity: "0.4" }, display.now);
  glide.set(dom(node), { transform: "", opacity: "" }, display.now + config.tickMs);
  display.frame();
  expect(node.style).toEqual({ transform: "", opacity: "" });
  expect(node.played.at(-1)!.keyframes.at(-1)).toMatchObject({ transform: "none", opacity: "1" });
});

test("only what changes is animated", () => {
  const display = page();
  const glide = createGlide(display.view);
  const node = element();
  glide.set(dom(node), { transform: x(0), opacity: "1" }, display.now);
  glide.set(dom(node), { transform: x(1), opacity: "1" }, display.now + config.tickMs);
  display.frame();
  for (const frame of node.played.at(-1)!.keyframes) expect("opacity" in frame).toBe(false);
});

test("the later of two writes in one tick is the tick's value", () => {
  const display = page();
  const glide = createGlide(display.view);
  const node = element();
  glide.set(dom(node), { transform: x(0) }, display.now);
  glide.set(dom(node), { transform: x(1) }, display.now + config.tickMs);
  glide.set(dom(node), { transform: x(2) }, display.now + config.tickMs);
  display.frame();
  const frames = node.played.at(-1)!.keyframes;
  expect(frames.map((frame) => xOf(frame.transform))).toEqual([0, 2]);
});

test("null ends an element's playback and leaves its styles alone", () => {
  const { glide, node, display } = run(6);
  const last = node.played.at(-1)!;
  glide.set(dom(node), null, display.now);
  expect(last.cancelled).toBe(true);
  expect(node.style.transform).toBe(x(5));
  const made = node.played.length;
  display.frame();
  expect(node.played.length).toBe(made);
});

test("an element that left the page mid-motion is dropped", () => {
  const { glide, node, display } = run(6);
  glide.set(dom(node), { transform: x(6) }, display.now);
  node.isConnected = false;
  const made = node.played.length;
  display.frame();
  expect(node.played.length).toBe(made);
  expect(node.played.at(-1)!.cancelled).toBe(true);
  expect(display.pending).toBe(0);
});

test("a page painted at the display's rate gets no playback and no lead", () => {
  const display = page(config.tickMs);
  const glide = createGlide(display.view);
  const node = element();
  expect(glide.lead).toBe(config.latencyMs - config.glassMs);
  for (let i = 0; i < 12; i += 1) {
    glide.set(dom(node), { transform: x(i) }, display.now);
    display.frame();
  }
  expect(glide.lead).toBe(0);
  const made = node.played.length;
  for (const animation of node.played) expect(animation.cancelled).toBe(true);
  for (let i = 12; i < 20; i += 1) {
    glide.set(dom(node), { transform: x(i) }, display.now);
    display.frame();
  }
  expect(node.played.length).toBe(made);
  expect(node.style.transform).toBe(x(19));
});

test("destroying cancels what is playing", () => {
  const { glide, node, display } = run(6);
  glide.destroy();
  expect(node.played.at(-1)!.cancelled).toBe(true);
  glide.set(dom(node), { transform: x(9) }, display.now);
  expect(node.style.transform).toBe(x(9));
  expect(display.pending).toBe(0);
});

test("panel placement and opening share a timeline through a reversal", () => {
  const display = page();
  const node = element();
  const settled: HTMLElement[] = [];
  const glide = createGlide(display.view, (el) => settled.push(el));
  const start = display.now;
  for (const [i, n] of [1, 2, 1, 0].entries()) {
    const time = start + i * config.tickMs;
    glide.set(dom(node), { translate: `${n}px 0px` }, time);
    glide.set(dom(node), { scale: String(1 - n / 10), clipPath: `inset(${n}px)` }, time);
    if (i % 2 === 1) display.frame();
  }
  expect(node.played.at(0)!.cancelled).toBe(true);
  expect(node.played.at(-1)!.keyframes.at(-1)).toMatchObject({
    translate: "0px 0px",
    scale: "1",
    clipPath: "inset(0px)",
  });
  display.frame();
  display.frame();
  expect(settled).toEqual([node]);
  expect(display.pending).toBe(0);
});

test("slow rendering updates cannot keep the initial rate probe running forever", () => {
  const display = page(100);
  createGlide(display.view);
  for (let i = 0; i < 5; i++) display.frame();
  expect(display.pending).toBe(0);
});

test("an unsupported animation start time leaves only the current inline style", () => {
  const display = page();
  const node = element();
  const animate = node.animate.bind(node);
  node.animate = (frames, options) => {
    const effect = animate(frames, options);
    Object.defineProperty(effect, "startTime", {
      set() {
        throw new Error("unsupported");
      },
    });
    return effect;
  };
  const glide = createGlide(display.view);
  glide.set(dom(node), { opacity: "0.3" }, display.now);
  glide.set(dom(node), { opacity: "0.6" }, display.now + config.tickMs);
  display.frame();
  expect(node.played.at(0)!.cancelled).toBe(true);
  expect(node.style.opacity).toBe("0.6");
});

test("inline writes skip properties that already hold the same value", () => {
  let writes = 0;
  let transform = "";
  let opacity = "1";
  const node = element();
  Object.defineProperties(node.style, {
    transform: {
      get: () => transform,
      set: (v: string) => {
        writes += 1;
        transform = v;
      },
    },
    opacity: {
      get: () => opacity,
      set: (v: string) => {
        writes += 1;
        opacity = v;
      },
    },
  });
  const target = dom(node);
  inlineGlide.set(target, { transform: "", opacity: "1" }, 0);
  expect(writes).toBe(0);
  inlineGlide.set(target, { transform: "scale(1.1)", opacity: "1" }, 16);
  expect(writes).toBe(1);
  inlineGlide.set(target, { transform: "scale(1.1)", opacity: "0.5" }, 32);
  expect(writes).toBe(2);
});
