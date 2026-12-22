// @vitest-environment jsdom
import { StrictMode, act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import {
  GlassButton,
  GlassColorPicker,
  GlassDialog,
  GlassDialogAction,
  GlassDialogActions,
  GlassDialogDescription,
  GlassDialogPopup,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassGroup,
  GlassPopover,
  GlassPopoverPopup,
  GlassPopoverTrigger,
  GlassScene,
  GlassSearchField,
  GlassSegmented,
  GlassSegmentedItem,
  GlassSelect,
  GlassSelectOption,
  GlassSelectPopup,
  GlassSelectTrigger,
  GlassSlider,
  GlassSurface,
  GlassSwitch,
  GlassToolbar,
  GlassToolbarButton,
} from "../src/react";
import { createGlassScene, primeEngineModules } from "../src/scene/scene";
import type { Capture } from "../src/capture";
import { SceneContext } from "../src/react/hooks";
import type { RenderClient } from "../src/render/client";

const hosts: HTMLElement[] = [];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  for (const host of hosts.splice(0)) host.remove();
  vi.restoreAllMocks();
});

test("React StrictMode mount/unmount works without matchMedia or ResizeObserver", () => {
  const prevMatchMedia = globalThis.matchMedia;
  const prevResizeObserver = globalThis.ResizeObserver;
  // Simulate a stripped-down test or embedded WebView environment.
  Reflect.deleteProperty(globalThis, "matchMedia");
  Reflect.deleteProperty(globalThis, "ResizeObserver");

  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  const root = createRoot(host);

  try {
    act(() => {
      root.render(
        <StrictMode>
          <GlassScene>
            <GlassSurface style={{ isolation: "auto" }}>Card</GlassSurface>
            <GlassButton>Click</GlassButton>
            <GlassSlider defaultValue={25} />
            <GlassSwitch defaultChecked />
            <GlassSegmented defaultValue="a">
              <GlassSegmentedItem value="a">A</GlassSegmentedItem>
              <GlassSegmentedItem value="b">B</GlassSegmentedItem>
            </GlassSegmented>
            <GlassToolbar>
              <GlassToolbarButton aria-label="One">1</GlassToolbarButton>
            </GlassToolbar>
            <GlassColorPicker />
            <GlassSearchField expandable />
            <GlassGroup>
              <GlassButton>Grouped</GlassButton>
            </GlassGroup>
            <GlassSelect defaultValue="a">
              <GlassSelectTrigger />
              <GlassSelectPopup>
                <GlassSelectOption value="a">Alpha</GlassSelectOption>
              </GlassSelectPopup>
            </GlassSelect>
            <GlassDialog defaultOpen>
              <GlassDialogTrigger>Open</GlassDialogTrigger>
              <GlassDialogPopup>
                <GlassDialogTitle>Title</GlassDialogTitle>
                <GlassDialogDescription>Body</GlassDialogDescription>
                <GlassDialogActions>
                  <GlassDialogAction>OK</GlassDialogAction>
                </GlassDialogActions>
              </GlassDialogPopup>
            </GlassDialog>
          </GlassScene>
        </StrictMode>,
      );
    });

    expect(host.querySelector("[data-lg-scene]")).not.toBeNull();
    expect(host.querySelector("[data-lg-button][data-lg-fallback]")).not.toBeNull();
    expect(host.querySelector("[data-lg-switch-thumb][data-lg-fallback]")).toBeNull();

    act(() => {
      root.unmount();
    });
    expect(host.innerHTML).toBe("");
  } finally {
    if (prevMatchMedia !== undefined) globalThis.matchMedia = prevMatchMedia;
    if (prevResizeObserver !== undefined) globalThis.ResizeObserver = prevResizeObserver;
  }
});

test("native labels survive slow startup, context loss and renderer failure while controls keep moving", async () => {
  const root = document.body.appendChild(document.createElement("div"));
  hosts.push(root);
  const button = root.appendChild(document.createElement("button"));
  Object.defineProperties(button, { offsetWidth: { value: 80 }, offsetHeight: { value: 30 } });
  button.getBoundingClientRect = () => new DOMRect(10, 10, 80, 30);
  let present!: Parameters<RenderClient["onPresented"]>[0];
  let callbacks!: Parameters<Parameters<typeof primeEngineModules>[0]>[0];
  let sequence = 0;
  const frames = new Set<FrameRequestCallback>();
  vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((callback) => {
    frames.add(callback);
    return frames.size;
  });
  vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => {});
  const tick = () => {
    const batch = [...frames];
    frames.clear();
    for (const callback of batch) callback(performance.now() + 50);
  };
  primeEngineModules(
    (options) => {
      callbacks = options;
      return {
        attach() {},
        swapped() {},
        detach() {},
        display() {},
        dispose() {},
        frame(update) {
          sequence = update.sequence;
        },
        prepare() {},
        inFlight: () => 0,
        onPresented(listener) {
          present = listener;
          return () => {};
        },
        onBackdrop: () => () => {},
      };
    },
    () => ({
      scrollDeltas: () => new Float32Array(0),
      scrolledFrom: () => false,
      invalidate() {},
      flush() {},
      destroy() {},
      addSource: () => () => {},
      scrollerOf: () => null,
      settled: () => true,
    }),
  );
  const scene = createGlassScene({ root });
  try {
    scene.addSurface(button, { labelsInGlass: true });
    await Promise.resolve();
    expect(sequence).toBeGreaterThan(0);
    present(sequence, performance.now());
    expect(button.hasAttribute("data-lg-fallback")).toBe(true);
    expect(button.hasAttribute("data-lg-labels")).toBe(false);
    button.querySelector("canvas")!.width = 180;
    tick();
    expect(button.hasAttribute("data-lg-fallback")).toBe(false);
    expect(button.hasAttribute("data-lg-labels")).toBe(true);
    callbacks.onLost();
    expect(button.hasAttribute("data-lg-labels")).toBe(false);
    expect(button.hasAttribute("data-lg-fallback")).toBe(true);
    callbacks.onReady();
    present(sequence, performance.now());
    expect(button.hasAttribute("data-lg-labels")).toBe(true);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    callbacks.onError("WebGL unavailable");
    await Promise.resolve();
    expect(button.querySelector("canvas")).toBeNull();
    expect(button.hasAttribute("data-lg-fallback")).toBe(true);
    expect(button.hasAttribute("data-lg-labels")).toBe(false);
    const motion = vi.fn(() => false);
    scene.animate(motion);
    tick();
    expect(motion).toHaveBeenCalled();
  } finally {
    scene.destroy();
  }
});

test("popups keep their own shaped preview instead of the CSS fallback body until glass shows", async () => {
  const root = document.body.appendChild(document.createElement("div"));
  hosts.push(root);
  const card = root.appendChild(document.createElement("div"));
  const popup = root.appendChild(document.createElement("div"));
  popup.setAttribute("data-lg-menu-popup", "");
  for (const element of [card, popup]) {
    Object.defineProperties(element, { offsetWidth: { value: 200 }, offsetHeight: { value: 120 } });
    element.getBoundingClientRect = () => new DOMRect(10, 10, 200, 120);
  }
  let present!: Parameters<RenderClient["onPresented"]>[0];
  let callbacks!: Parameters<Parameters<typeof primeEngineModules>[0]>[0];
  let sequence = 0;
  vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation(() => 1);
  vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => {});
  primeEngineModules(
    (options) => {
      callbacks = options;
      return {
        attach() {},
        swapped() {},
        detach() {},
        display() {},
        dispose() {},
        frame(update) {
          sequence = update.sequence;
        },
        prepare() {},
        inFlight: () => 0,
        onPresented(listener) {
          present = listener;
          return () => {};
        },
        onBackdrop: () => () => {},
      };
    },
    () => ({
      scrollDeltas: () => new Float32Array(0),
      scrolledFrom: () => false,
      invalidate() {},
      flush() {},
      destroy() {},
      addSource: () => () => {},
      scrollerOf: () => null,
      settled: () => true,
    }),
  );
  const scene = createGlassScene({ root });
  try {
    scene.addSurface(card);
    scene.addSurface(popup);
    await Promise.resolve();
    expect(card.hasAttribute("data-lg-fallback")).toBe(true);
    expect(popup.hasAttribute("data-lg-fallback")).toBe(false);
    for (const element of [card, popup]) element.querySelector("canvas")!.width = 400;
    present(sequence, performance.now());
    expect(card.hasAttribute("data-lg-entered")).toBe(true);
    expect(popup.hasAttribute("data-lg-entered")).toBe(true);
    callbacks.onLost();
    expect(card.hasAttribute("data-lg-fallback")).toBe(true);
    expect(popup.hasAttribute("data-lg-fallback")).toBe(false);
    expect(popup.hasAttribute("data-lg-entered")).toBe(false);
    // Without a renderer at all, every body falls back to CSS for good.
    vi.spyOn(console, "warn").mockImplementation(() => {});
    callbacks.onError("WebGL unavailable");
    await Promise.resolve();
    expect(popup.hasAttribute("data-lg-fallback")).toBe(true);
  } finally {
    scene.destroy();
  }
});

function primeTestScene(
  frame: RenderClient["frame"] = () => {},
  settled: Capture["settled"] = () => true,
  onPresented: RenderClient["onPresented"] = () => () => {},
) {
  const fakeClient: RenderClient = {
    attach: () => {},
    swapped: () => {},
    detach: () => {},
    display: () => {},
    frame,
    prepare: () => {},
    inFlight: () => 0,
    onPresented,
    onBackdrop: () => () => {},
    dispose: () => {},
  };
  const fakeCapture: Capture = {
    scrollDeltas: () => new Float32Array(0),
    scrolledFrom: () => false,
    invalidate: () => {},
    flush: () => {},
    addSource: () => () => {},
    scrollerOf: () => null,
    settled,
    destroy: () => {},
  };
  let draw!: () => void;
  primeEngineModules(
    (options) => {
      draw = () => options.onReady();
      return fakeClient;
    },
    () => fakeCapture,
  );
  return () => draw();
}

test("iOS draws popover children one by one, then holds them until the reveal ends", async () => {
  vi.stubGlobal("GestureEvent", Event);
  const scroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollTo");
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: vi.fn(), configurable: true });
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
  vi.spyOn(globalThis, "requestAnimationFrame").mockReturnValue(1);
  const root = document.body.appendChild(document.createElement("div"));
  hosts.push(root);
  const panel = root.appendChild(document.createElement("div"));
  const child = panel.appendChild(document.createElement("button"));
  const second = panel.appendChild(document.createElement("button"));
  panel.setAttribute("data-lg-popover", "");
  panel.setAttribute("data-lg-revealing", "");
  for (const element of [panel, child, second]) {
    Object.defineProperties(element, { offsetWidth: { value: 160 }, offsetHeight: { value: 80 } });
    element.getBoundingClientRect = () => new DOMRect(30, 30, 160, 80);
  }
  let present!: Parameters<RenderClient["onPresented"]>[0];
  let frame!: Parameters<RenderClient["frame"]>[0];
  const frames: number[][] = [];
  const draw = primeTestScene(
    (update) => {
      frame = update;
      frames.push(update.surfaces.map((s) => s.id));
    },
    undefined,
    (listener) => {
      present = listener;
      return () => {};
    },
  );
  const scene = createGlassScene({ root });
  try {
    const body = scene.addSurface(panel);
    const button = scene.addSurface(child);
    const other = scene.addSurface(second);
    await Promise.resolve();
    const sent = () => frames.at(-1);
    for (let i = 0; i < 10; i++) draw();
    // The panel first, then a control every third frame, each once.
    const all = frames.slice(frames.findIndex((ids) => ids.length > 0));
    expect(all.slice(0, 8)).toEqual([
      [body.id],
      [body.id],
      [body.id],
      [body.id, button.id],
      [body.id],
      [body.id],
      [body.id, other.id],
      [body.id],
    ]);
    for (const element of [child, second]) element.querySelector("canvas")!.width = 320;
    present(frame.sequence, performance.now());
    draw();
    expect(sent()).toEqual([body.id]);
    expect(frame.offscreen.map((s) => s.id)).toEqual([button.id, other.id]);
    button.update({ tint: "red" });
    draw();
    expect(sent()).toContain(button.id);
    draw();
    expect(sent()).toEqual([body.id]);
    panel.removeAttribute("data-lg-revealing");
    scene.invalidate(panel);
    draw();
    expect(sent()).toEqual([body.id, button.id, other.id]);
  } finally {
    scene.destroy();
    if (scroll) Object.defineProperty(HTMLElement.prototype, "scrollTo", scroll);
    else Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
    vi.unstubAllGlobals();
  }
});

test("folding bars hand off the selected icon only when its new frame is ready", () => {
  const root = document.body.appendChild(document.createElement("div"));
  hosts.push(root);
  const bar = root.appendChild(document.createElement("div"));
  Object.defineProperties(bar, { offsetWidth: { value: 258 }, offsetHeight: { value: 58 } });
  bar.getBoundingClientRect = () => new DOMRect(10, 10, 258, 58);
  const pending = new Set<FrameRequestCallback>();
  vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((callback) => {
    pending.add(callback);
    return pending.size;
  });
  vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => {});
  let present!: Parameters<RenderClient["onPresented"]>[0];
  let ready = true;
  let frame!: Parameters<RenderClient["frame"]>[0];
  primeTestScene(
    (update) => {
      frame = update;
    },
    (owner) => owner === undefined || ready,
    (listener) => {
      present = listener;
      return () => {};
    },
  );
  const scene = createGlassScene({ root });
  let now = performance.now();
  const draw = () => {
    now += 20;
    const batch = [...pending];
    pending.clear();
    for (const tick of batch) tick(now);
    return frame.surfaces[0]?.labelsInGlass;
  };
  try {
    const surface = scene.addSurface(bar, { steady: true, labelsInGlass: true });
    expect(draw()).toBe(true);
    bar.querySelector("canvas")!.width = 400;
    present(frame.sequence, now);
    surface.update({ labelsInGlass: false });
    expect(draw()).toBe(false);
    expect(bar.hasAttribute("data-lg-labels")).toBe(true);
    present(frame.sequence, now);
    expect(bar.hasAttribute("data-lg-labels")).toBe(false);

    ready = false;
    surface.update({ labelsInGlass: true });
    expect(draw()).toBe(false);
    present(frame.sequence, now);
    expect(bar.hasAttribute("data-lg-ink")).toBe(true);
    expect(bar.hasAttribute("data-lg-labels")).toBe(false);
    ready = true;
    scene.requestFrame();
    expect(draw()).toBe(true);
    expect(bar.hasAttribute("data-lg-ink")).toBe(true);
    present(frame.sequence, now);
    expect(bar.hasAttribute("data-lg-ink")).toBe(false);
    expect(bar.hasAttribute("data-lg-labels")).toBe(true);
  } finally {
    scene.destroy();
  }
});

test("a replacing popover merges both bodies and drops its shadow only during dismissal", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  hosts.push(host);
  const frames: Parameters<RenderClient["frame"]>[0][] = [];
  primeTestScene((update) => frames.push(update));
  const pending = new Set<FrameRequestCallback>();
  vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((callback) => {
    pending.add(callback);
    return pending.size;
  });
  vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => {});
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(240);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(160);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.hasAttribute("data-lg-button")
      ? new DOMRect(108, 40, 44, 44)
      : new DOMRect(10, 40, 240, 160);
  });
  const scene = createGlassScene({ root: host });
  const root = createRoot(host);
  const render = (open: boolean) =>
    act(() => {
      root.render(
        <SceneContext value={{ scene, engine: null, fallback: null, root: host }}>
          <GlassPopover open={open}>
            <GlassPopoverTrigger>Settings</GlassPopoverTrigger>
            <GlassPopoverPopup replaceTrigger>Options</GlassPopoverPopup>
          </GlassPopover>
        </SceneContext>,
      );
    });
  try {
    await Promise.resolve();
    render(true);
    const panel = host.querySelector<HTMLElement>("[data-lg-popover]")!;
    const trigger = host.querySelector("button")!;
    const id = scene.surfaceOf(panel)!.id;
    let now = performance.now();
    const step = (ms: number) => {
      now += ms;
      act(() => {
        const batch = [...pending];
        pending.clear();
        for (const tick of batch) tick(now);
      });
      return frames.at(-1)?.surfaces.find((item) => item.id === id);
    };
    const first = step(24);
    expect(first?.shapes).toHaveLength(2);
    expect(first?.shapes?.[0]?.rect.width).toBeLessThan(240);
    expect(first?.material?.shadow).toBeTruthy();
    expect(panel.style.transform).toBe("");
    expect(panel.querySelector("[data-lg-menu-face-proxy]")?.textContent).toBe("Settings");
    expect(trigger.hasAttribute("data-lg-hidden")).toBe(true);
    render(false);
    const closing = step(16);
    expect(closing?.material?.shadow).toBeNull();
    expect(closing?.bleed).toEqual(first?.bleed);
    render(true);
    expect(step(16)?.material?.shadow).toBeTruthy();
    step(1200);
    expect(host.querySelector<HTMLElement>("[data-lg-popover-clip]")?.style.clipPath).toBe("");
    render(false);
    step(1500);
    expect(panel.isConnected).toBe(false);
    expect(trigger.hasAttribute("data-lg-hidden")).toBe(false);
  } finally {
    act(() => root.unmount());
    scene.destroy();
  }
});

test("scene preserves consumer inline isolation style and tracks shape-only motion without marking layoutChanged", () => {
  const prevMatchMedia = globalThis.matchMedia;
  Reflect.deleteProperty(globalThis, "matchMedia");

  primeTestScene();

  const root = document.createElement("div");
  const keepIso = document.createElement("div");
  keepIso.style.isolation = "auto";
  const blankIso = document.createElement("div");
  root.append(keepIso, blankIso);
  document.body.append(root);
  hosts.push(root);

  const rafQueue: FrameRequestCallback[] = [];
  vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((cb) => {
    rafQueue.push(cb);
    return rafQueue.length;
  });
  vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => {});
  const drainRaf = (t: number) => {
    for (const cb of rafQueue.splice(0)) cb(t);
  };

  const scene = createGlassScene({ root });
  try {
    const h1 = scene.addSurface(keepIso);
    const h2 = scene.addSurface(blankIso);
    expect(keepIso.style.isolation).toBe("auto");
    expect(blankIso.style.isolation).toBe("isolate");

    h1.remove();
    h2.remove();
    expect(keepIso.style.isolation).toBe("auto");
    expect(blankIso.style.isolation).toBe("");
    expect(keepIso.hasAttribute("data-lg-surface")).toBe(false);
    expect(keepIso.hasAttribute("data-lg-fading")).toBe(false);

    // Drive frames after startEngine's initial draw so initial `measureAll` clears, then compare
    // shape-only (`movesLayout: false`) vs layout-moving (`movesLayout: true`) animations.
    const base = performance.now() + 100;
    const stopShape = scene.animate(() => true, { movesLayout: false });
    drainRaf(base);
    drainRaf(base + 20);
    expect(scene.layoutChanged).toBe(false);
    stopShape();

    // A group registers before its children move. It must see this frame's
    // transform, even on the first frame after the layout was still.
    let position = 0;
    let measured = 0;
    const stopGroup = scene.animate(
      () => {
        if (scene.layoutChanged) measured = position;
        return false;
      },
      { movesLayout: false },
    );
    const stopLayout = scene.animate(
      () => {
        position++;
        return true;
      },
      { movesLayout: true },
    );
    drainRaf(base + 40);
    expect(scene.layoutChanged).toBe(true);
    expect(measured).toBeGreaterThan(0);
    expect(measured).toBe(position);
    stopLayout();
    stopGroup();
  } finally {
    scene.destroy();
    if (prevMatchMedia !== undefined) globalThis.matchMedia = prevMatchMedia;
  }
});

test("the scene tells the worker which glass motion its surfaces can show, once per change", () => {
  const prepared: (readonly string[])[] = [];
  const fakeClient: RenderClient = {
    attach: () => {},
    swapped: () => {},
    detach: () => {},
    display: () => {},
    frame: () => {},
    prepare: (motion) => prepared.push(motion),
    inFlight: () => 0,
    onPresented: () => () => {},
    onBackdrop: () => () => {},
    dispose: () => {},
  };
  const fakeCapture: Capture = {
    scrollDeltas: () => new Float32Array(0),
    scrolledFrom: () => false,
    invalidate: () => {},
    flush: () => {},
    addSource: () => () => {},
    scrollerOf: () => null,
    settled: () => true,
    destroy: () => {},
  };
  primeEngineModules(
    () => fakeClient,
    () => fakeCapture,
  );
  const root = document.createElement("div");
  const button = document.createElement("div");
  const toggle = document.createElement("div");
  root.append(button, toggle);
  document.body.append(root);
  hosts.push(root);
  const rafQueue: FrameRequestCallback[] = [];
  vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((cb) => {
    rafQueue.push(cb);
    return rafQueue.length;
  });
  vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => {});
  let now = performance.now() + 100;
  const frame = () => {
    now += 16;
    for (const cb of rafQueue.splice(0)) cb(now);
  };

  const scene = createGlassScene({ root });
  try {
    scene.addSurface(button);
    frame();
    expect(prepared).toEqual([]);
    // A switch: a lens without a body.
    const thumb = scene.addSurface(toggle, { body: false, lensHeight: 30 });
    frame();
    expect(prepared).toEqual([["thumb"]]);
    // Nothing new to say: nothing is sent.
    scene.requestFrame();
    frame();
    expect(prepared).toHaveLength(1);
    // Now a segmented control's lens over its body.
    thumb.update({ body: true });
    frame();
    expect(prepared.at(-1)).toEqual(["lens"]);
    thumb.remove();
    frame();
    expect(prepared.at(-1)).toEqual([]);
  } finally {
    scene.destroy();
  }
});
