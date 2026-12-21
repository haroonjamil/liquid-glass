// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, expect, test } from "vite-plus/test";
import {
  GlassMenu,
  GlassMenuItem,
  GlassMenuPopup,
  GlassMenuSubmenu,
  GlassMenuSubmenuPopup,
  GlassMenuSubmenuTrigger,
  GlassMenuTrigger,
} from "../src/react/menu";

beforeAll(() => {
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    // Reduced motion: panels open and close at once.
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

let chosen: string[] = [];

function mount(container?: HTMLElement) {
  chosen = [];
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() =>
    root!.render(
      <GlassMenu defaultOpen>
        <GlassMenuTrigger aria-label="More options">•••</GlassMenuTrigger>
        <GlassMenuPopup aria-label="Options" container={container}>
          <GlassMenuItem>Copy</GlassMenuItem>
          <GlassMenuSubmenu presentation="side">
            <GlassMenuSubmenuTrigger>Sort By</GlassMenuSubmenuTrigger>
            <GlassMenuSubmenuPopup aria-label="Sort">
              {["Name", "Date"].map((name) => (
                <GlassMenuItem key={name} onSelect={() => chosen.push(name)}>
                  {name}
                </GlassMenuItem>
              ))}
            </GlassMenuSubmenuPopup>
          </GlassMenuSubmenu>
          <GlassMenuItem>Paste</GlassMenuItem>
        </GlassMenuPopup>
      </GlassMenu>,
    ),
  );
}

const menu = () => document.querySelector<HTMLElement>('[aria-label="Options"]');
const submenu = () => document.querySelector<HTMLElement>('[aria-label="Sort"]');
const row = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("[data-lg-menu-item]")].find((item) =>
    item.textContent?.startsWith(name),
  )!;
const pointer = (type: string, target: HTMLElement, x = 0, y = 0) =>
  act(() => {
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerType: "mouse" }),
    );
  });
const openSubmenu = () =>
  act(() => {
    row("Sort By").click();
  });

test("a side submenu renders over the page, not inside its menu's scrolling content", () => {
  mount();
  openSubmenu();
  const panel = submenu()!;
  expect(row("Sort By").getAttribute("aria-controls")).toBe(panel.id);
  // Inside the content, the content's scroll mask and clipping would hide it.
  expect(menu()!.querySelector("[data-lg-menu-content]")!.contains(panel)).toBe(false);
  expect(panel.parentElement).toBe(menu()!.parentElement);
});

test("a side submenu renders where its menu's panel does", () => {
  const container = document.body.appendChild(document.createElement("div"));
  mount(container);
  openSubmenu();
  expect(menu()!.parentElement).toBe(container);
  expect(submenu()!.parentElement).toBe(container);
});

test("pressing a side submenu's row chooses it rather than dismissing the menu", () => {
  mount();
  openSubmenu();
  pointer("pointerdown", row("Name"));
  expect(menu()).not.toBeNull();
  expect(submenu()).not.toBeNull();
  act(() => {
    row("Name").click();
  });
  expect(chosen).toEqual(["Name"]);
  expect(menu()).toBeNull();
});

/** Puts the open submenu beside the menu, to the right of the pointer. */
const placeSubmenu = () => {
  submenu()!.getBoundingClientRect = () => new DOMRect(300, 0, 256, 144);
};

test("a side submenu stays open while the pointer crosses a row on its way there", () => {
  mount();
  pointer("pointermove", row("Sort By"), 100, 50);
  placeSubmenu();
  pointer("pointermove", row("Paste"), 150, 60);
  expect(row("Sort By").getAttribute("aria-expanded")).toBe("true");
});

test("a side submenu closes when the pointer moves to another row away from it", () => {
  mount();
  pointer("pointermove", row("Sort By"), 100, 50);
  placeSubmenu();
  pointer("pointermove", row("Paste"), 60, 60);
  expect(row("Sort By").getAttribute("aria-expanded")).toBe("false");
  expect(submenu()).toBeNull();
});
