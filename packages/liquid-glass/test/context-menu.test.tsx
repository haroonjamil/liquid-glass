// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, expect, test, vi } from "vite-plus/test";
import {
  GlassContextMenu,
  GlassContextMenuTrigger,
  GlassMenuItem,
  GlassMenuPopup,
} from "../src/react/menu";

let reducedMotion = true;
let frames: FrameRequestCallback[] = [];

beforeAll(() => {
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    // The library keeps the query it made, so the answer is read live.
    matchMedia: () => ({
      get matches() {
        return reducedMotion;
      },
    }),
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    // Frames run only when the test steps them, so it can stop the close halfway.
    requestAnimationFrame: (callback: FrameRequestCallback) => frames.push(callback),
    cancelAnimationFrame: () => {},
  });
  Object.defineProperty(document.documentElement, "clientWidth", { value: 1200 });
  Object.defineProperty(document.documentElement, "clientHeight", { value: 800 });
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    get(this: HTMLElement) {
      return this.hasAttribute("data-lg-menu-popup") ? 256 : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    get(this: HTMLElement) {
      return this.hasAttribute("data-lg-menu-content") ? 300 : 0;
    },
  });
  Object.assign(Element.prototype, { getAnimations: () => [] });
});

let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  vi.useRealTimers();
  document.body.replaceChildren();
  frames = [];
  reducedMotion = true;
});

function mount() {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() =>
    root!.render(
      <GlassContextMenu>
        <GlassContextMenuTrigger style={{ width: 1200, height: 800 }}>Area</GlassContextMenuTrigger>
        <GlassMenuPopup>
          <GlassMenuItem>Copy</GlassMenuItem>
          <GlassMenuItem>Paste</GlassMenuItem>
        </GlassMenuPopup>
      </GlassContextMenu>,
    ),
  );
}

const area = () => document.querySelector<HTMLElement>("[data-lg-context-trigger]")!;
const popup = () => document.querySelector<HTMLElement>("[data-lg-menu-popup]");
const at = () => [popup()!.style.left, popup()!.style.top];

/** A right-click as a browser sends it: the press (which closes an open menu), then the menu. */
function rightClick(x: number, y: number) {
  act(() => {
    area().dispatchEvent(new Event("pointerdown", { bubbles: true }));
  });
  act(() => {
    area().dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y }),
    );
  });
}

function step(count: number) {
  let now = performance.now();
  for (let index = 0; index < count; index += 1) {
    const due = frames;
    frames = [];
    now += 1000 / 60;
    act(() => due.forEach((callback) => callback(now)));
  }
}

test("a second right-click moves an open context menu to the new point", () => {
  mount();
  rightClick(100, 100);
  expect(at()).toEqual(["100px", "100px"]);
  rightClick(400, 300);
  expect(at()).toEqual(["400px", "300px"]);
  expect(popup()!.getAttribute("aria-hidden")).toBeNull();
  expect(area().hasAttribute("data-lg-menu-open")).toBe(true);
});

test("a right-click while the menu closes grows it afresh from the new point", () => {
  reducedMotion = false;
  mount();
  rightClick(100, 100);
  step(60);
  expect(at()).toEqual(["100px", "100px"]);
  // Dismissed: it shrinks back towards (100, 100), and is still on screen partway.
  act(() => {
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  });
  step(4);
  expect(popup()).not.toBeNull();
  rightClick(400, 300);
  expect(at()).toEqual(["400px", "300px"]);
  // The drop starts as a point at the pointer, not turning back from where it was.
  const clip = popup()!.querySelector<HTMLElement>("[data-lg-menu-clip]")!;
  expect(clip.style.clipPath).toBe("inset(0px 256px 300px 0px)");
  step(60);
  expect(at()).toEqual(["400px", "300px"]);
  expect(clip.style.clipPath).toBe("");
});

function touch(type: string, clientX = 100) {
  const event = new MouseEvent(type, { bubbles: true, clientX, clientY: 100 });
  Object.defineProperties(event, { pointerType: { value: "touch" }, pointerId: { value: 1 } });
  act(() => {
    area().dispatchEvent(event);
  });
}

function waitForTouch(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

test("a context press opens on release at 400ms or automatically at 725ms", () => {
  vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] });
  mount();
  touch("pointerdown");
  waitForTouch(399);
  touch("pointerup");
  expect(popup()).toBeNull();
  touch("pointerdown");
  waitForTouch(400);
  expect(popup()).toBeNull();
  touch("pointerup");
  expect(at()).toEqual(["100px", "100px"]);
  touch("pointerdown", 250);
  waitForTouch(724);
  expect(popup()).toBeNull();
  waitForTouch(1);
  expect(at()).toEqual(["250px", "100px"]);
});

test("touch movement cancels outside 10px before highlight and 20px after it", () => {
  vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] });
  mount();
  for (const [ms, delta] of [
    [149, 11],
    [150, 21],
  ] as const) {
    touch("pointerdown");
    waitForTouch(ms);
    touch("pointermove", 100 + delta);
    waitForTouch(725);
    touch("pointerup");
    expect(popup()).toBeNull();
  }
  touch("pointerdown");
  waitForTouch(150);
  touch("pointermove", 120);
  waitForTouch(575);
  expect(at()).toEqual(["100px", "100px"]);
});
