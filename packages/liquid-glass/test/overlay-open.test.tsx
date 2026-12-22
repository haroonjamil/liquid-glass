// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, expect, test } from "vite-plus/test";
import { SceneContext, type SceneContextValue } from "../src/react/hooks";
import type { GlassScene, GlassSurfaceHandle } from "../src/scene/scene";
import { createTelemetry } from "../src/scene/telemetry";
import {
  GlassMenu,
  GlassMenuItem,
  GlassMenuPopup,
  GlassMenuTrigger,
  GlassSelect,
  GlassSelectOption,
  GlassSelectPopup,
  GlassSelectTrigger,
} from "../src/react";

beforeAll(() => {
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    matchMedia: () => ({ matches: true }),
  });
  Object.assign(Element.prototype, { getAnimations: () => [] });
});

let root: ReturnType<typeof createRoot> | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.replaceChildren();
});

function makeSceneContext(): SceneContextValue {
  const fakeSurface = (element: HTMLElement): GlassSurfaceHandle => ({
    id: 1,
    element,
    size: { width: 180, height: 36 },
    radii: [18, 18, 18, 18],
    smoothing: 1,
    tone: "light",
    onTone: () => () => {},
    setShapes() {},
    update() {},
    remove() {},
  });
  const fakeScene: GlassScene = {
    root: document.body,
    telemetry: createTelemetry({ enabled: false }),
    material: "regular",
    appearance: "light",
    reducedMotion: true,
    controllers: false,
    error: null,
    layoutChanged: false,
    addSurface: (el) => fakeSurface(el),
    surfaceOf: () => null,
    frameOf: () => ({ next: 0, shown: 0 }),
    glide() {},
    glideLead: 0,
    animate: () => () => {},
    addSource: () => () => {},
    requestFrame() {},
    invalidate() {},
    drawn: () => Promise.resolve(),
    configure() {},
    createDragPad: () => null,
    destroy() {},
  };
  return { scene: fakeScene, engine: null, fallback: null, root: document.body };
}

function mount(ui: ReactNode) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root?.render(ui));
  return host;
}

test("mounting a menu's face proxy does not re-render menu items while still proxying the trigger face", () => {
  let itemRenders = 0;
  function TrackedItem({ label }: { label: string }) {
    itemRenders += 1;
    return <GlassMenuItem>{label}</GlassMenuItem>;
  }

  mount(
    <SceneContext value={makeSceneContext()}>
      <GlassMenu>
        <GlassMenuTrigger>More</GlassMenuTrigger>
        <GlassMenuPopup>
          <TrackedItem label="Copy" />
          <TrackedItem label="Share" />
          <TrackedItem label="Delete" />
        </GlassMenuPopup>
      </GlassMenu>
    </SceneContext>,
  );

  const trigger = document.querySelector<HTMLButtonElement>("button");
  expect(trigger).not.toBeNull();
  expect(itemRenders).toBe(0);

  act(() => {
    trigger?.click();
  });

  expect(trigger?.hasAttribute("data-lg-face-proxied")).toBe(true);
  expect(document.querySelector("[data-lg-menu-face-proxy] [data-lg-menu-face]")).not.toBeNull();
  // Each item rendered once for the open transition (not twice when faceHost attached).
  expect(itemRenders).toBe(3);
});

test("select popup still widens to --lg-anchor-width when the trigger is wider than options", () => {
  mount(
    <GlassSelect defaultValue="a">
      <GlassSelectTrigger aria-label="Choice" />
      <GlassSelectPopup>
        <GlassSelectOption value="a">A</GlassSelectOption>
        <GlassSelectOption value="b">B</GlassSelectOption>
      </GlassSelectPopup>
    </GlassSelect>,
  );

  const trigger = document.querySelector<HTMLButtonElement>("[role='combobox']");
  expect(trigger).not.toBeNull();
  if (trigger) {
    trigger.getBoundingClientRect = () => ({
      left: 20,
      top: 40,
      right: 260,
      bottom: 84,
      width: 240,
      height: 44,
      x: 20,
      y: 40,
      toJSON: () => ({}),
    });
  }

  act(() => {
    trigger?.click();
  });

  const popup = document.querySelector<HTMLElement>("[data-lg-select-popup]");
  expect(popup).not.toBeNull();
  expect(popup?.style.getPropertyValue("--lg-anchor-width")).toBe("240px");
});
