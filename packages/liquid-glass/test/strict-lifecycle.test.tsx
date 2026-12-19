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
    expect(host.querySelector("[data-lg-button]")).not.toBeNull();

    act(() => {
      root.unmount();
    });
    expect(host.innerHTML).toBe("");
  } finally {
    if (prevMatchMedia !== undefined) globalThis.matchMedia = prevMatchMedia;
    if (prevResizeObserver !== undefined) globalThis.ResizeObserver = prevResizeObserver;
  }
});

test("scene preserves consumer inline isolation style and tracks shape-only motion without marking layoutChanged", () => {
  const prevMatchMedia = globalThis.matchMedia;
  Reflect.deleteProperty(globalThis, "matchMedia");

  const fakeClient: RenderClient = {
    attach: () => {},
    detach: () => {},
    display: () => {},
    frame: () => {},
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
