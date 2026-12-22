import { expect, test } from "vite-plus/test";
import { createSpring, springTo } from "../src/core/spring";
import { forecastSprings } from "../src/scene/ios/forecast";
import {
  createGlide,
  glide as config,
  glideAnimationId,
  glideKeyframes,
  inlineGlide,
  type GlidePlan,
} from "../src/scene/ios/glide";

interface Played {
  keyframes: Keyframe[];
  duration: number;
  fill: string;
  id: string;
  startTime: number;
  cancelled: boolean;
  /** How often its keyframes were replaced while it ran. */
  changed: number;
}

/** An element that records the animations it is handed. */
function element() {
  const played: Played[] = [];
  const node = {
    style: { transform: "", opacity: "" },
    isConnected: true,
    played,
    animate(keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      const animation = {
        keyframes,
        duration: Number(options.duration),
        fill: options.fill ?? "none",
        id: options.id ?? "",
        startTime: NaN,
        cancelled: false,
        changed: 0,
        effect: {
          setKeyframes(next: Keyframe[]) {
            animation.keyframes = next;
            animation.changed += 1;
          },
          updateTiming({ duration }: { duration: number }) {
            animation.duration = duration;
          },
        },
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

/** Px moved `ticks` ticks into the motion the tests play: 1, 3, 6, 10, ... */
const travel = (ticks: number) => (ticks * (ticks + 1)) / 2;

/** The rest of a motion through `at(tick)`, from `tick` to `end`. */
const planned = (
  key: string | number,
  at: (tick: number) => number,
  tick: number,
  end: number,
): GlidePlan => ({
  key,
  frames: () =>
    Array.from({ length: Math.max(0, end - tick) }, (_, i) => ({ transform: x(at(tick + i + 1)) })),
});

/** Ticks at 120 Hz of a motion that lasts `end`, with a rendering update after every second one. */
function run(ticks: number, end = 16, display = page()) {
  const glide = createGlide(display.view);
  const node = element();
  const start = display.now;
  const tick = (i: number, at = travel, key: string | number = 0) => {
    glide.set(
      dom(node),
      { transform: x(at(i)) },
      start + i * config.tickMs,
      planned(key, at, i, end),
    );
    if (i % 2 === 1) display.frame();
  };
  for (let i = 0; i < ticks; i += 1) tick(i);
  return { glide, node, display, start, tick };
}

test("without playback a style is written inline and nothing more", () => {
  const node = element();
  inlineGlide.set(dom(node), { transform: x(3), opacity: "0.5" }, 0, planned(0, travel, 0, 4));
  expect(node.style).toEqual({ transform: x(3), opacity: "0.5" });
  expect(node.played).toEqual([]);
});

test("the inline style is the newest value on every tick", () => {
  const { node } = run(7);
  expect(node.style.transform).toBe(x(travel(6)));
});

test("a value whose motion isn't known is written inline and nothing more", () => {
  const display = page();
  const glide = createGlide(display.view);
  const node = element();
  for (let i = 0; i < 6; i += 1) {
    glide.set(dom(node), { transform: x(i) }, display.now + i * config.tickMs);
    if (i % 2 === 1) display.frame();
  }
  expect(node.style.transform).toBe(x(5));
  expect(node.played).toEqual([]);
});

test("a motion is one animation from start to end, a constant time late", () => {
  const { node, start } = run(16);
  expect(node.played.length).toBe(1);
  const [animation] = node.played;
  expect(animation).toMatchObject({ id: glideAnimationId, fill: "backwards", changed: 0 });
  // It sets off a frame early, from what was on screen before.
  const lead = 1000 / 60;
  expect(animation!.startTime).toBeCloseTo(start - lead + config.latencyMs);
  expect(animation!.duration).toBeCloseTo(lead + 16 * config.tickMs);
  expect(animation!.keyframes[0]!.offset).toBe(0);
  expect(animation!.keyframes.at(-1)!.offset).toBe(1);
  for (let i = 0; i <= 16; i += 1)
    expect(shownAt(animation!, start + i * config.tickMs + config.latencyMs)).toBeCloseTo(
      travel(i),
    );
});

test("a new course changes the animation without a jump in what it shows", () => {
  const { node, display, start, tick } = run(6);
  const before = { ...node.played[0]! };
  // From tick 6 on it goes back at the speed it had.
  const back = (i: number) => (i <= 6 ? travel(i) : travel(6) - (i - 6) * 6);
  tick(6, back, "back");
  tick(7, back, "back");
  expect(node.played.length).toBe(1);
  const after = node.played[0]!;
  expect(after.cancelled).toBe(false);
  expect(after.changed).toBe(1);
  // Whatever is on screen when the change lands was in both.
  for (let time = display.now - config.tickMs; time <= start + 6 * config.tickMs + 16; time += 1)
    expect(shownAt(after, time)).toBeCloseTo(shownAt(before, time));
  expect(shownAt(after, start + 12 * config.tickMs + config.latencyMs)).toBeCloseTo(back(12));
});

test("motion that outlasts its plan carries on from there", () => {
  const { node, start, tick } = run(16, 8);
  expect(node.played.length).toBe(1);
  expect(node.played[0]!.changed).toBeGreaterThan(0);
  tick(16);
  tick(17);
  expect(shownAt(node.played[0]!, start + 14 * config.tickMs + config.latencyMs)).toBeCloseTo(
    travel(14),
  );
});

test("once everything planned has shown, the track and its frames stop", () => {
  const settled: HTMLElement[] = [];
  const display = page();
  const glide = createGlide(display.view, (el) => settled.push(el));
  const node = element();
  const start = display.now;
  for (let i = 0; i <= 8; i += 1) {
    const time = start + i * config.tickMs;
    // The last frame is at rest and has nothing ahead of it.
    glide.set(
      dom(node),
      { transform: x(travel(i)) },
      time,
      i < 8 ? planned(0, travel, i, 8) : undefined,
    );
    if (i % 2 === 1) display.frame();
  }
  expect(node.played[0]!.cancelled).toBe(false);
  for (let i = 0; i < 6; i += 1) display.frame();
  expect(node.played.length).toBe(1);
  expect(settled).toEqual([node]);
  expect(node.style.transform).toBe(x(travel(8)));
  expect(display.pending).toBe(0);
});

test("a motion cut short shows what was last written", () => {
  const { glide, node, start } = run(4);
  glide.set(dom(node), { transform: x(50) }, start + 4 * config.tickMs);
  expect(node.played[0]!.cancelled).toBe(true);
  expect(node.style.transform).toBe(x(50));
});

test("a new course after a pause between ticks starts from what played meanwhile", () => {
  const { node, display, start, tick } = run(4, 30);
  const before = { ...node.played[0]! };
  // The page is busy for five ticks, and then the finger is somewhere else.
  const on = (i: number) => travel(9) + (i - 9) * 2;
  tick(9, on, "moved");
  expect(display.now).toBeGreaterThan(start);
  const after = node.played[0]!;
  expect(after.changed).toBe(1);
  // What was on screen by then, `latencyMs` behind tick 9, and up to it.
  for (let i = 7; i <= 9; i += 1) {
    const time = start + i * config.tickMs + config.latencyMs;
    expect(shownAt(after, time)).toBeCloseTo(shownAt(before, time));
  }
  expect(shownAt(after, start + 12 * config.tickMs + config.latencyMs)).toBeCloseTo(on(12));
});

test("a cleared style plays back as no transform and full opacity", () => {
  const display = page();
  const glide = createGlide(display.view);
  const node = element();
  const rest = { transform: "", opacity: "" };
  glide.set(dom(node), { transform: "scale(0.9)", opacity: "0.4" }, display.now, {
    key: 0,
    frames: () => [rest],
  });
  display.frame();
  expect(node.played.at(-1)!.keyframes.at(-1)).toMatchObject({ transform: "none", opacity: "1" });
});

test("only what changes is animated", () => {
  const display = page();
  const glide = createGlide(display.view);
  const node = element();
  glide.set(dom(node), { transform: x(0), opacity: "1" }, display.now, {
    key: 0,
    frames: () => [{ transform: x(1), opacity: "1" }],
  });
  display.frame();
  for (const frame of node.played.at(-1)!.keyframes) expect("opacity" in frame).toBe(false);
});

test("a motion does not show before the glass does", () => {
  const display = page();
  const glide = createGlide(display.view);
  const node = element();
  node.style.transform = x(-20);
  glide.set(dom(node), { transform: x(4) }, display.now, planned(0, travel, 0, 8));
  // In the same task: the page paints the inline style with the animation over it.
  const [animation] = node.played;
  expect(node.style.transform).toBe(x(4));
  expect(shownAt(animation!, display.now)).toBeCloseTo(-20);
  expect(shownAt(animation!, display.now + config.latencyMs - 1000 / 60)).toBeCloseTo(-20);
  expect(shownAt(animation!, display.now + config.latencyMs)).toBeCloseTo(4);
});

test("the later of two writes in one tick is the tick's value", () => {
  const { glide, node, display, start } = run(1, 3);
  const at = start + config.tickMs;
  glide.set(dom(node), { transform: x(1) }, at, planned(0, travel, 1, 3));
  glide.set(dom(node), { transform: x(2) }, at, planned(0, travel, 1, 3));
  display.frame();
  expect(shownAt(node.played[0]!, at + config.latencyMs)).toBeCloseTo(2);
});

test("null ends an element's playback and leaves its styles alone", () => {
  const { glide, node, display } = run(6);
  glide.set(dom(node), null, display.now);
  expect(node.played[0]!.cancelled).toBe(true);
  expect(node.style.transform).toBe(x(travel(5)));
  display.frame();
  expect(node.played.length).toBe(1);
});

test("an element that left the page mid-motion is dropped", () => {
  const { node, display } = run(6);
  node.isConnected = false;
  display.frame();
  expect(node.played.length).toBe(1);
  expect(node.played[0]!.cancelled).toBe(true);
  expect(display.pending).toBe(0);
});

test("a page painted at the display's rate gets no playback", () => {
  const display = page(config.tickMs);
  const glide = createGlide(display.view);
  const node = element();
  const step = (i: number) => {
    glide.set(dom(node), { transform: x(travel(i)) }, display.now, planned(0, travel, i, 40));
    display.frame();
  };
  for (let i = 0; i < 12; i += 1) step(i);
  const made = node.played.length;
  for (const animation of node.played) expect(animation.cancelled).toBe(true);
  for (let i = 12; i < 20; i += 1) step(i);
  expect(node.played.length).toBe(made);
  expect(node.style.transform).toBe(x(travel(19)));
});

test("destroying cancels what is playing", () => {
  const { glide, node, display } = run(6);
  glide.destroy();
  expect(node.played[0]!.cancelled).toBe(true);
  glide.set(dom(node), { transform: x(9) }, display.now, planned(0, travel, 6, 16));
  expect(node.style.transform).toBe(x(9));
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
  glide.set(dom(node), { opacity: "0.3" }, display.now, {
    key: 0,
    frames: () => [{ opacity: "0.6" }],
  });
  display.frame();
  expect(node.played[0]!.cancelled).toBe(true);
  expect(node.style.opacity).toBe("0.3");
});

test("a spring takes far fewer keyframes than ticks and stays where the ticks put it", () => {
  const moved = createSpring(0);
  const grown = createSpring(1);
  springTo(moved, 180, { dampingRatio: 0.7, response: 0.4 });
  springTo(grown, 1.3, { dampingRatio: 0.6, response: 0.35 });
  const samples = forecastSprings([moved, grown], () => ({ x: moved.value, s: grown.value })).map(
    ({ value }, i) => ({
      at: i * config.tickMs,
      style: { transform: `${x(value.x)} scale(${value.s})` },
    }),
  );
  const keyframes = glideKeyframes(samples)!;
  expect(keyframes.length).toBeLessThan(samples.length / 2);
  const animation = {
    keyframes,
    startTime: 0,
    duration: samples.at(-1)!.at,
  } as Played;
  for (const { at, style } of samples)
    expect(Math.abs(shownAt(animation, at) - xOf(style.transform))).toBeLessThan(0.05);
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
