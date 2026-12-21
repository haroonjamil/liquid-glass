import { afterEach, expect, test } from "vite-plus/test";
import { createActivity, IDLE_SCAN_MS, SCAN_EVERY_MS } from "../src/scene/activity";

const saved = {
  Element: globalThis.Element,
  KeyframeEffect: globalThis.KeyframeEffect,
  requestAnimationFrame: globalThis.requestAnimationFrame,
  cancelAnimationFrame: globalThis.cancelAnimationFrame,
  performanceNow: performance.now,
};

afterEach(() => {
  globalThis.Element = saved.Element;
  globalThis.KeyframeEffect = saved.KeyframeEffect;
  globalThis.requestAnimationFrame = saved.requestAnimationFrame;
  globalThis.cancelAnimationFrame = saved.cancelAnimationFrame;
  performance.now = saved.performanceNow;
});

class FakeElement {
  isConnected = true;
  ignored = false;
  surface = false;
  hasSurfaceDescendant = false;

  constructor(opts: { surface?: boolean; hasSurfaceDescendant?: boolean; ignored?: boolean } = {}) {
    this.surface = opts.surface ?? false;
    this.hasSurfaceDescendant = opts.hasSurfaceDescendant ?? false;
    this.ignored = opts.ignored ?? false;
  }

  closest(selector: string): FakeElement | null {
    if (selector === "[data-lg-ignore]" && this.ignored) return this;
    return null;
  }

  hasAttribute(name: string): boolean {
    return name === "data-lg-surface" && this.surface;
  }

  querySelector(selector: string): FakeElement | null {
    if (selector === "[data-lg-surface]" && this.hasSurfaceDescendant) return this;
    return null;
  }
}

class FakeKeyframeEffect {
  readonly target: FakeElement | null;
  constructor(target: FakeElement | null) {
    this.target = target;
  }
}

class FakeAnimation {
  id = "";
  playState: AnimationPlayState = "running";
  readonly effect: FakeKeyframeEffect | null;
  private readonly listeners = new Map<string, Set<() => void>>();

  constructor(target: FakeElement | null, kind: "script" | "css-anim" | "css-trans" = "script") {
    this.effect = target ? new FakeKeyframeEffect(target) : null;
    if (kind === "css-anim") Object.assign(this, { animationName: "fade" });
    if (kind === "css-trans") Object.assign(this, { transitionProperty: "transform" });
  }

  addEventListener(type: string, handler: () => void, options?: AddEventListenerOptions): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(handler);
    options?.signal?.addEventListener("abort", () => set?.delete(handler));
  }

  emit(type: "finish" | "cancel" | "remove"): void {
    this.playState = type === "finish" ? "finished" : "idle";
    const handlers = this.listeners.get(type);
    if (!handlers) return;
    for (const handler of Array.from(handlers)) handler();
  }
}

function harness() {
  let now = 1000;
  let nextFrameId = 1;
  const frames = new Map<number, FrameRequestCallback>();
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  let animations: FakeAnimation[] = [];
  let getAnimationsCalls = 0;

  globalThis.Element = FakeElement as unknown as typeof Element;
  globalThis.KeyframeEffect = FakeKeyframeEffect as unknown as typeof KeyframeEffect;
  performance.now = () => now;
  globalThis.requestAnimationFrame = (callback: FrameRequestCallback) => {
    const id = nextFrameId++;
    frames.set(id, callback);
    return id;
  };
  globalThis.cancelAnimationFrame = (id: number) => {
    frames.delete(id);
  };

  const doc = {
    addEventListener(
      type: string,
      handler: (event: unknown) => void,
      options?: AddEventListenerOptions,
    ) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(handler);
      options?.signal?.addEventListener("abort", () => set?.delete(handler));
    },
    getAnimations() {
      getAnimationsCalls += 1;
      return animations as unknown as Animation[];
    },
  } as unknown as Document;

  return {
    doc,
    advance(ms: number) {
      now += ms;
    },
    setAnimations(next: FakeAnimation[]) {
      animations = next;
    },
    get scanCount() {
      return getAnimationsCalls;
    },
    dispatch(type: string, event: Record<string, unknown> = {}) {
      const handlers = listeners.get(type);
      if (!handlers) return;
      for (const handler of Array.from(handlers)) handler(event);
    },
    flushFrames() {
      const pending = [...frames.entries()];
      frames.clear();
      for (const [, cb] of pending) cb(now);
    },
  };
}

test("peek() never invokes doc.getAnimations() and prunes disconnected or stopped animations", () => {
  const env = harness();
  const surface = new FakeElement({ surface: true });
  const scriptTarget = new FakeElement({ hasSurfaceDescendant: true });
  const scriptAnim = new FakeAnimation(scriptTarget);
  let changes = 0;
  const activity = createActivity(env.doc, () => {
    changes += 1;
  });

  expect(activity.peek()).toBe(false);
  expect(env.scanCount).toBe(0);

  // CSS transition tracked by events without scanning.
  env.dispatch("transitionrun", { target: surface, propertyName: "transform" });
  expect(activity.peek()).toBe(true);
  expect(env.scanCount).toBe(0);
  expect(changes).toBe(1);

  // Disconnecting the CSS target prunes it on peek() without scanning.
  surface.isConnected = false;
  expect(activity.peek()).toBe(false);
  expect(env.scanCount).toBe(0);

  // Discover a scripted animation once, then peek() without re-scanning.
  env.setAnimations([scriptAnim]);
  expect(activity.check(false)).toBe(true);
  expect(env.scanCount).toBe(1);

  expect(activity.peek()).toBe(true);
  expect(env.scanCount).toBe(1);

  // Pausing or disconnecting the scripted animation prunes it on peek() without scanning.
  scriptAnim.playState = "paused";
  expect(activity.peek()).toBe(false);
  expect(env.scanCount).toBe(1);

  activity.destroy();
});

test("check(true) throttles to IDLE_SCAN_MS until hint() or input bypasses it", () => {
  const env = harness();
  const surface = new FakeElement({ surface: true });
  let changes = 0;
  const activity = createActivity(env.doc, () => {
    changes += 1;
  });

  // Initial idle check scans once.
  expect(activity.check(true)).toBe(false);
  expect(env.scanCount).toBe(1);

  // Within IDLE_SCAN_MS, idle checks do not re-scan.
  env.advance(IDLE_SCAN_MS - 1);
  expect(activity.check(true)).toBe(false);
  expect(env.scanCount).toBe(1);

  // Once IDLE_SCAN_MS elapses, check(true) scans again.
  env.advance(2);
  expect(activity.check(true)).toBe(false);
  expect(env.scanCount).toBe(2);

  // hint() bypasses the idle throttle immediately.
  const anim = new FakeAnimation(surface);
  env.setAnimations([anim]);
  env.advance(4);
  activity.hint();
  expect(activity.check(true)).toBe(true);
  expect(env.scanCount).toBe(3);

  // Finish the first animation, then verify input bypasses throttle on the very next rAF.
  anim.emit("finish");
  expect(changes).toBe(1);
  expect(activity.peek()).toBe(false);

  const nextAnim = new FakeAnimation(surface);
  env.setAnimations([nextAnim]);
  env.advance(2);
  env.dispatch("pointerdown");
  env.advance(2);
  env.flushFrames();
  expect(env.scanCount).toBe(4);
  expect(changes).toBe(2);
  expect(activity.peek()).toBe(true);

  // If check(true) already scanned on the next frame after input, the input rAF does not double-scan.
  nextAnim.emit("finish");
  const thirdAnim = new FakeAnimation(surface);
  env.setAnimations([thirdAnim]);
  env.advance(2);
  env.dispatch("click");
  env.advance(2);
  expect(activity.check(true)).toBe(true);
  expect(env.scanCount).toBe(5);
  env.flushFrames();
  expect(env.scanCount).toBe(5);

  activity.destroy();
});

test("scriptedAnimations() shares one doc.getAnimations() scan in the same frame", () => {
  const env = harness();
  const surface = new FakeElement({ surface: true });
  const content = new FakeElement();
  const cssAnim = new FakeAnimation(content, "css-anim");
  const cssTrans = new FakeAnimation(content, "css-trans");
  const surfaceAnim = new FakeAnimation(surface);
  const contentAnim = new FakeAnimation(content);
  env.setAnimations([cssAnim, cssTrans, surfaceAnim, contentAnim]);

  const activity = createActivity(env.doc, () => {});

  // First check scans once; scriptedAnimations() in the same frame reuses that exact scan.
  expect(activity.active).toBe(true);
  expect(env.scanCount).toBe(1);

  const shared = activity.scriptedAnimations();
  expect(env.scanCount).toBe(1);
  expect(shared).toEqual([
    surfaceAnim as unknown as Animation,
    contentAnim as unknown as Animation,
  ]);

  // Another check within SCAN_EVERY_MS also reuses the same scan.
  env.advance(SCAN_EVERY_MS - 1);
  expect(activity.active).toBe(true);
  expect(activity.scriptedAnimations().length).toBe(2);
  expect(env.scanCount).toBe(1);

  // Once SCAN_EVERY_MS passes, scriptedAnimations() refreshes the shared scan once.
  env.advance(2);
  expect(activity.scriptedAnimations().length).toBe(2);
  expect(env.scanCount).toBe(2);
  expect(activity.active).toBe(true);
  expect(env.scanCount).toBe(2);

  activity.destroy();
});

test("non-CSS animations moving a surface vs inside root are tracked and cleaned up on finish/cancel", () => {
  const env = harness();
  const surface = new FakeElement({ surface: true });
  const ignoredSurface = new FakeElement({ surface: true, ignored: true });
  const content = new FakeElement();
  const surfaceAnim = new FakeAnimation(surface);
  const ignoredAnim = new FakeAnimation(ignoredSurface);
  const contentAnim = new FakeAnimation(content);
  let changes = 0;

  const activity = createActivity(env.doc, () => {
    changes += 1;
  });

  // Content-only and ignored animations do not count as moving a surface, but are returned to capture.
  env.setAnimations([contentAnim, ignoredAnim]);
  expect(activity.active).toBe(false);
  expect(activity.peek()).toBe(false);
  expect(activity.scriptedAnimations()).toEqual([
    contentAnim as unknown as Animation,
    ignoredAnim as unknown as Animation,
  ]);

  // Cancelling a non-surface animation removes it from scriptedAnimations() even before next scan.
  contentAnim.emit("cancel");
  expect(activity.scriptedAnimations()).toEqual([ignoredAnim as unknown as Animation]);
  expect(changes).toBe(0);

  // A surface-moving animation activates tracking and fires onChange on finish.
  env.setAnimations([surfaceAnim]);
  activity.hint();
  expect(activity.active).toBe(true);
  expect(activity.peek()).toBe(true);
  expect(activity.scriptedAnimations()).toEqual([surfaceAnim as unknown as Animation]);

  surfaceAnim.emit("finish");
  expect(changes).toBe(1);
  expect(activity.peek()).toBe(false);
  expect(activity.scriptedAnimations()).toEqual([]);

  // Same cleanup on cancel.
  const cancelledAnim = new FakeAnimation(surface);
  env.setAnimations([cancelledAnim]);
  activity.hint();
  expect(activity.active).toBe(true);
  cancelledAnim.emit("cancel");
  expect(changes).toBe(2);
  expect(activity.peek()).toBe(false);
  expect(activity.scriptedAnimations()).toEqual([]);

  activity.destroy();
});

test("a CSS animation that began before the scene listened keeps surfaces measured until it ends", () => {
  for (const kind of ["css-anim", "css-trans"] as const) {
    const env = harness();
    const entrance = new FakeAnimation(new FakeElement({ hasSurfaceDescendant: true }), kind);
    const unrelated = new FakeAnimation(new FakeElement(), kind);
    env.setAnimations([entrance, unrelated]);
    let changes = 0;

    // Its start event has already fired, so only a scan can find it.
    const activity = createActivity(env.doc, () => {
      changes += 1;
    });
    expect(activity.active).toBe(true);

    changes = 0;
    entrance.emit("finish");
    expect(changes).toBe(1);
    expect(activity.active).toBe(false);
    activity.destroy();
  }
});

test("the scene's own playback of inline styles is not handed to the capture", () => {
  const h = harness();
  const activity = createActivity(h.doc, () => {});
  const label = new FakeAnimation(new FakeElement());
  label.id = "lg-glide";
  const page = new FakeAnimation(new FakeElement());
  const panel = new FakeAnimation(new FakeElement({ surface: true }));
  panel.id = "lg-panel";
  h.setAnimations([label, page, panel]);
  h.advance(SCAN_EVERY_MS);
  expect(activity.scriptedAnimations()).toEqual([page]);
  expect(activity.peek()).toBe(false);
  activity.destroy();
});
