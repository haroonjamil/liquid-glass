// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, expect, test } from "vite-plus/test";
import { scaleAround } from "../src/capture/walk";
import { fixedContainer, frameOf, intoFrame } from "../src/react/fixed-frame";
import { GlassMenu, GlassMenuItem, GlassMenuPopup, GlassMenuTrigger } from "../src/react/menu";

beforeAll(() => {
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    matchMedia: () => ({ matches: true }),
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  });
  Object.assign(Element.prototype, { getAnimations: () => [] });
});

let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.replaceChildren();
});

const box = (el: Element, x: number, y: number, width: number, height: number) =>
  Object.assign(el, {
    getBoundingClientRect: () => new DOMRect(x, y, width, height),
  });

/** A 400 × 800 screen shown at half its size, 100px right and 50px down. */
function phone() {
  const screen = document.body.appendChild(document.createElement("div"));
  screen.style.transform = "scale(0.5)";
  box(screen, 100, 50, 200, 400);
  for (const [name, value] of Object.entries({
    offsetWidth: 400,
    offsetHeight: 800,
    clientWidth: 400,
    clientHeight: 800,
  }))
    Object.defineProperty(screen, name, { value });
  return screen;
}

test("fixed boxes are placed in the nearest transformed ancestor, in its own px", () => {
  const screen = phone();
  const inner = screen.appendChild(document.createElement("div"));
  expect(fixedContainer(inner)).toBe(screen);
  expect(fixedContainer(screen)).toBeNull();
  const frame = frameOf(screen);
  expect(frame).toEqual({ x: 100, y: 50, scale: 0.5, width: 400, height: 800 });
  expect(intoFrame(frame, new DOMRect(150, 100, 40, 20))).toEqual({
    x: 100,
    y: 100,
    width: 80,
    height: 40,
  });
});

test("without one they are placed in the window", () => {
  const plain = document.body.appendChild(document.createElement("div"));
  const frame = frameOf(fixedContainer(plain));
  const rect = new DOMRect(150, 100, 40, 20);
  expect(intoFrame(frame, rect)).toEqual({ x: 150, y: 100, width: 40, height: 20 });
  expect(frame.height).toBe(window.innerHeight);
});

test("the scale around a scene multiplies up its ancestors, without its own", () => {
  const outer = document.body.appendChild(document.createElement("div"));
  outer.style.transform = "scale(0.5)";
  const middle = outer.appendChild(document.createElement("div"));
  middle.style.transform = "translate(10px, 4px) scale(0.8)";
  const scene = middle.appendChild(document.createElement("div"));
  scene.style.transform = "scale(3)";
  // jsdom leaves transforms as written; browsers compute them to a matrix.
  outer.style.transform = "matrix(0.5, 0, 0, 0.5, 0, 0)";
  middle.style.transform = "matrix(0.8, 0, 0, 0.8, 10, 4)";
  expect(scaleAround(scene)).toBeCloseTo(0.4);
});

test("a menu in a scaled screen opens at its trigger", () => {
  const screen = phone();
  const host = screen.appendChild(document.createElement("div"));
  root = createRoot(host);
  const menu = (open: boolean) => (
    <GlassMenu open={open}>
      <GlassMenuTrigger ref={(el: HTMLElement | null) => void (el && box(el, 150, 100, 40, 20))}>
        More
      </GlassMenuTrigger>
      <GlassMenuPopup aria-label="Options" container={screen}>
        <GlassMenuItem>Copy</GlassMenuItem>
      </GlassMenuPopup>
    </GlassMenu>
  );
  act(() => root!.render(menu(false)));
  act(() => root!.render(menu(true)));
  const popup = document.querySelector<HTMLElement>('[aria-label="Options"]')!;
  expect([popup.style.left, popup.style.top]).toEqual(["100px", "100px"]);
  expect(popup.style.getPropertyValue("--lg-anchor-width")).toBe("80px");
});
