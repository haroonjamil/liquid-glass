// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, afterEach, test, expect, vi } from "vite-plus/test";
import {
  GlassActionSheet,
  GlassActionSheetTrigger,
  GlassActionSheetPopup,
  GlassActionSheetTitle,
  GlassActionSheetAction,
  GlassButton,
  GlassPageControl,
  GlassMorph,
  GlassTabBar,
  GlassTab,
  GlassPopover,
  GlassPopoverTrigger,
  GlassPopoverPopup,
  GlassPopoverTitle,
  GlassPopoverClose,
  GlassSelect,
  GlassSelectTrigger,
  GlassSelectPopup,
  GlassSelectOption,
} from "../src/react";

import { GlassSlider, GlassSwitch } from "../src/react";
import * as engine from "../src/react/engine";
import { morphScale } from "../src/react/group";
import { SceneContext } from "../src/react/hooks";

const reducedMotion = { matches: true };
beforeAll(() => {
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    matchMedia: () => reducedMotion,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  });
  Object.assign(Element.prototype, { getAnimations: () => [] });
});
let root: ReturnType<typeof createRoot>;
function render(element: ReactNode) {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root.render(element));
}
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  reducedMotion.matches = true;
  vi.unstubAllGlobals();
});
function motionFrames() {
  reducedMotion.matches = false;
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0;
  let time = performance.now();
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    frames.set(++id, cb);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (handle: number) => frames.delete(handle));
  return (ms: number) =>
    act(() => {
      time += ms;
      const queue = [...frames.values()];
      frames.clear();
      for (const tick of queue) tick(time);
    });
}

const get = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const click = (selector: string) => act(() => get(selector).click());
function key(el: EventTarget, name: string) {
  act(() => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
  });
}
function pointer(el: Element, type: string, x = 0) {
  act(() => {
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x }));
  });
}

test("a switch tap toggles once, whenever its click arrives", () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "performance"] });
  try {
    render(
      <SceneContext value={{ scene: null, engine, fallback: null, root: null }}>
        <GlassSwitch />
      </SceneContext>,
    );
    const control = get("[role=switch]");
    const on = () => control.getAttribute("aria-checked") === "true";
    let expected = false;
    for (const late of [0, 5, 50, 300]) {
      pointer(control, "pointerdown");
      pointer(control, "pointerup");
      expected = !expected;
      expect(on()).toBe(expected);
      // A touch's click comes in a later task, a mouse's in the same one.
      if (late) vi.advanceTimersByTime(late);
      click("[role=switch]");
      expect(on()).toBe(expected);
    }
    // A drag has no click: one from the keyboard later on still toggles.
    pointer(control, "pointerdown");
    pointer(control, "pointerup");
    vi.advanceTimersByTime(1000);
    click("[role=switch]");
    expect(on()).toBe(expected);
  } finally {
    vi.useRealTimers();
  }
});

test("small pointer movements still toggle a switch once, but dragging back does not", () => {
  const changed = vi.fn();
  render(
    <SceneContext value={{ scene: null, engine, fallback: null, root: null }}>
      <GlassSwitch style={{ width: 63 }} onCheckedChange={changed} />
    </SceneContext>,
  );
  const control = get("[role=switch]");
  Object.defineProperty(control, "offsetWidth", { value: 63 });
  control.getBoundingClientRect = () => new DOMRect(0, 0, 63, 28);
  get("[data-lg-switch-thumb]").style.width = "37px";
  const press = (...moves: number[]) => {
    pointer(control, "pointerdown", 22);
    for (const x of moves) pointer(control, "pointermove", x);
    pointer(control, "pointerup", moves.at(-1));
    click("[role=switch]");
  };
  press(23, 21);
  expect(control.getAttribute("aria-checked")).toBe("true");
  press(18);
  expect(control.getAttribute("aria-checked")).toBe("false");
  press(36, 22);
  expect(changed.mock.calls).toEqual([[true], [false]]);
});

test("morph keeps the first tool usable and makes folded children inert", () => {
  const tools = (expanded: boolean) => (
    <GlassMorph expanded={expanded}>
      <GlassButton>Edit</GlassButton>
      <GlassButton>Draw</GlassButton>
    </GlassMorph>
  );
  render(tools(false));
  expect(get("[data-lg-piece][inert]").textContent).toBe("Draw");
  expect(get("[data-lg-piece]").textContent).toBe("Edit");
  act(() => root.render(tools(true)));
  expect(get("[data-lg-piece][inert]")).toBeNull();
  expect(get("[data-lg-piece]:last-child").style.opacity).toBe("1");
});

test("morph tapers the glass merge before the folded pieces disappear", () => {
  const tools = (expanded: boolean) => (
    <GlassMorph expanded={expanded}>
      <GlassButton>Edit</GlassButton>
      <GlassButton>Draw</GlassButton>
    </GlassMorph>
  );
  render(tools(true));
  const group = get("[data-lg-morph]");
  const frame = motionFrames();
  act(() => root.render(tools(false)));
  expect(morphScale.get(group)).toBe(1);
  frame(160);
  const mid = morphScale.get(group)!;
  expect(mid).toBeGreaterThan(0);
  expect(mid).toBeLessThan(1);
  frame(250);
  expect(morphScale.get(group)).toBeLessThan(0.04);
  frame(800);
  expect(morphScale.get(group)).toBe(0);
  expect(get("[data-lg-piece]").style.transform).toContain("scale(1)");
});

test("page control scrubs from the original dot window, supports RTL and clamps after a resize", () => {
  const changes: number[] = [];
  const pages = (count: number) => (
    <GlassPageControl
      count={count}
      maxVisible={5}
      defaultValue={4}
      onValueChange={(n) => changes.push(n)}
    />
  );
  render(pages(10));
  const slider = get("[role=slider]");
  expect(document.querySelectorAll("[data-lg-dot]")).toHaveLength(5);
  expect(slider.getAttribute("aria-valuenow")).toBe("5");
  get("[data-lg-dots]").getBoundingClientRect = () => new DOMRect(10, 0, 80, 40);
  pointer(slider, "pointerdown", 66);
  pointer(slider, "pointermove", 82);
  pointer(slider, "pointerup", 82);
  pointer(slider, "pointermove", 18);
  expect(changes).toEqual([5, 6]);
  slider.style.direction = "rtl";
  key(slider, "ArrowRight");
  key(slider, "Home");
  key(slider, "End");
  expect(changes).toEqual([5, 6, 5, 0, 9]);
  act(() => root.render(pages(3)));
  expect(slider.getAttribute("aria-valuenow")).toBe("3");
  act(() => root.render(pages(0)));
  expect(get("[role=slider]")).toBeNull();
});

test("controlled page selections report changes without replacing the supplied value", () => {
  const changes: number[] = [];
  render(<GlassPageControl count={6} value={2} onValueChange={(v) => changes.push(v)} />);
  key(get("[role=slider]"), "End");
  expect(changes).toEqual([5]);
  expect(get("[role=slider]").getAttribute("aria-valuenow")).toBe("3");
});

test("the selected tab survives scroll minimization, activation and reverse scroll", () => {
  const target = document.createElement("div");
  const scroll = (top: number) =>
    act(() => {
      target.scrollTop = top;
      target.dispatchEvent(new Event("scroll"));
    });
  render(
    <GlassTabBar minimizeOnScroll scrollTarget={target} defaultValue="a">
      <GlassTab value="a" label="Home" icon="H" />
      <GlassTab value="b" label="Search" icon="S" />
    </GlassTabBar>,
  );
  click('[data-value="b"]');
  scroll(5);
  expect(document.querySelectorAll("[role=tab]")).toHaveLength(2);
  scroll(42);
  expect(document.querySelectorAll("[role=tab]")).toHaveLength(1);
  expect(get("[role=tab]").dataset.value).toBe("b");
  click("[role=tab]");
  expect(document.querySelectorAll("[role=tab]")).toHaveLength(2);
  scroll(88);
  scroll(30);
  expect(get("[data-minimized]")).toBeNull();
  expect(get("[aria-selected=true]").dataset.value).toBe("b");
});

test("popover manages focus, flips near the bottom, and restores a replaced trigger", () => {
  render(
    <GlassPopover>
      <GlassPopoverTrigger>Settings</GlassPopoverTrigger>
      <GlassPopoverPopup side="bottom" replaceTrigger>
        <GlassPopoverTitle>Options</GlassPopoverTitle>
        <GlassPopoverClose>Done</GlassPopoverClose>
      </GlassPopoverPopup>
    </GlassPopover>,
  );
  const source = get("[aria-haspopup=dialog]");
  source.getBoundingClientRect = () => new DOMRect(30, window.innerHeight - 6, 40, 40);
  click("[aria-haspopup=dialog]");
  const popup = get("[data-lg-popover]");
  expect(popup.dataset.side).toBe("top");
  expect(source.getAttribute("aria-controls")).toBe(popup.id);
  expect(source.hasAttribute("data-lg-hidden")).toBe(true);
  expect(popup.getAttribute("aria-labelledby")).toBe(get("h2").id);
  expect(document.activeElement?.textContent).toBe("Done");
  click("[data-lg-dialog-action]");
  expect(get("[data-lg-popover]")).toBeNull();
  expect(document.activeElement).toBe(source);
  expect(source.hasAttribute("data-lg-hidden")).toBe(false);
});

test("popover tracks the content box and carries the returning select through an alignment change", () => {
  const settings = (align: "start" | "end") => (
    <GlassPopover defaultOpen>
      <GlassPopoverTrigger>Settings</GlassPopoverTrigger>
      <GlassPopoverPopup side="top" align={align}>
        <GlassSelect defaultValue="a">
          <GlassSelectTrigger aria-label="Color" />
          <GlassSelectPopup>
            <GlassSelectOption value="a">Red</GlassSelectOption>
          </GlassSelectPopup>
        </GlassSelect>
      </GlassPopoverPopup>
    </GlassPopover>
  );
  render(settings("start"));
  const popup = get("[data-lg-popover]");
  get("[aria-haspopup=dialog]").getBoundingClientRect = () => new DOMRect(400, 380, 44, 44);
  Object.defineProperty(popup, "offsetWidth", { value: 300 });
  Object.defineProperty(get("[data-lg-popover-content]"), "offsetHeight", { value: 214 });
  Object.defineProperty(get("[data-lg-popover-scroll]"), "scrollHeight", { value: 226 });
  act(() => {
    window.dispatchEvent(new Event("resize"));
  });
  expect(popup.style.top).toBe("154px");
  expect(popup.style.left).toBe("400px");
  click("[role=combobox]");
  const menu = get("[role=listbox]");
  const left = parseFloat(menu.style.left);
  const frame = motionFrames();
  key(menu, "Escape");
  act(() => root.render(settings("end")));
  expect(popup.style.left).toBe("400px");
  frame(100);
  const mid = parseFloat(popup.style.left);
  expect(mid).toBeGreaterThan(144);
  expect(mid).toBeLessThan(400);
  expect(parseFloat(menu.style.left) - left).toBeCloseTo(mid - 400);
  expect(popup.style.top).toBe("154px");
  frame(1100);
  expect(popup.style.left).toBe("144px");
  expect(get("[role=listbox]")).toBeNull();
});

test("a portalled select can open, dismiss and choose within the popover", () => {
  render(
    <GlassPopover defaultOpen>
      <GlassPopoverTrigger>Settings</GlassPopoverTrigger>
      <GlassPopoverPopup aria-label="Settings">
        <GlassSelect defaultValue="a">
          <GlassSelectTrigger aria-label="Color" />
          <GlassSelectPopup>
            <GlassSelectOption value="a">Red</GlassSelectOption>
            <GlassSelectOption value="b">Blue</GlassSelectOption>
          </GlassSelectPopup>
        </GlassSelect>
      </GlassPopoverPopup>
    </GlassPopover>,
  );
  click("[role=combobox]");
  key(get("[role=listbox]"), "Escape");
  expect(get("[role=listbox]")).toBeNull();
  expect(get("[data-lg-popover]")).toBeTruthy();
  click("[role=combobox]");
  const option = get("[role=option]:last-child");
  pointer(option, "pointerdown");
  act(() => option.click());
  expect(get("[role=combobox]").textContent).toContain("Blue");
  pointer(document.body, "pointerdown");
  expect(get("[data-lg-popover]")).toBeNull();
});

test("action sheets handle cancel, prevented actions and Escape as a modal", () => {
  render(
    <GlassActionSheet>
      <GlassActionSheetTrigger>Actions</GlassActionSheetTrigger>
      <GlassActionSheetPopup contained>
        <GlassActionSheetTitle>Draft</GlassActionSheetTitle>
        <GlassActionSheetAction variant="destructive" onClick={(e) => e.preventDefault()}>
          Discard
        </GlassActionSheetAction>
        <GlassActionSheetAction variant="cancel">Cancel</GlassActionSheetAction>
      </GlassActionSheetPopup>
    </GlassActionSheet>,
  );
  click("[aria-haspopup=dialog]");
  expect(get("[data-placement=bottom][data-contained]")).toBeTruthy();
  click("[data-lg-sheet-action=destructive]");
  expect(get("[aria-modal=true]")).toBeTruthy();
  click("[data-lg-sheet-action=cancel]");
  expect(get("[aria-modal=true]")).toBeNull();
  click("[aria-haspopup=dialog]");
  key(document, "Escape");
  expect(get("[data-lg-action-sheet]")).toBeNull();
  expect(document.activeElement).toBe(get("[aria-haspopup=dialog]"));
});

test("Escape closes only the inner popover, then restores focus to the outer trigger", () => {
  render(
    <GlassPopover>
      <GlassPopoverTrigger>Parent</GlassPopoverTrigger>
      <GlassPopoverPopup aria-label="Parent">
        <GlassPopover>
          <GlassPopoverTrigger>Child</GlassPopoverTrigger>
          <GlassPopoverPopup aria-label="Child">
            <button type="button">Action</button>
          </GlassPopoverPopup>
        </GlassPopover>
      </GlassPopoverPopup>
    </GlassPopover>,
  );
  click("[aria-haspopup=dialog]");
  click("[data-lg-popover] [aria-haspopup=dialog]");
  expect(document.querySelectorAll("[data-lg-popover]")).toHaveLength(2);
  key(document.activeElement!, "Escape");
  expect(document.querySelectorAll("[data-lg-popover]")).toHaveLength(1);
  expect(document.activeElement?.textContent).toBe("Child");
  key(document.activeElement!, "Escape");
  expect(document.activeElement?.textContent).toBe("Parent");
});

test("a controlled compact bar requests expansion without changing selection", () => {
  const requested: boolean[] = [];
  const changes: string[] = [];
  render(
    <GlassTabBar
      minimized
      value="b"
      onMinimizedChange={(n) => requested.push(n)}
      onValueChange={(v) => changes.push(v)}
    >
      <GlassTab value="a" label="Home" icon="H" />
      <GlassTab value="b" label="Search" icon="S" />
    </GlassTabBar>,
  );
  click("[role=tab]");
  expect(requested).toEqual([false]);
  expect(changes).toEqual([]);
  expect(document.querySelectorAll("[role=tab]")).toHaveLength(1);
});

test("slider progress custom properties live on fill and thumb, leaving the slider root unmutated", () => {
  const slider = (value: number) => <GlassSlider value={value} min={0} max={100} />;
  render(slider(25));
  const host = get("[data-lg-slider]");
  const fill = get("[data-lg-slider-fill]");
  const thumb = get("[data-lg-slider-thumb]");
  expect(host.style.getPropertyValue("--lg-slider-fraction")).toBe("");
  expect(fill.style.getPropertyValue("--lg-slider-fraction")).toBe("0.25");
  expect(thumb.style.getPropertyValue("--lg-slider-fraction")).toBe("0.25");
  expect(fill.style.getPropertyValue("--_lg-progress")).toBe(
    "var(--_lg-position,var(--lg-slider-fraction))",
  );
  act(() => root.render(slider(75)));
  expect(host.getAttribute("style")).toBeNull();
  expect(fill.style.getPropertyValue("--lg-slider-fraction")).toBe("0.75");
  expect(thumb.style.getPropertyValue("--lg-slider-fraction")).toBe("0.75");
});
