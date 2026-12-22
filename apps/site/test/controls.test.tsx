// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, expect, test, vi } from "vite-plus/test";
import { createAgent } from "@ui-sdk/react/agent";
import { LibraryRail } from "../src/components/LibraryRail";
import { REGISTRY } from "../src/demos/registry";
import { TintPicker } from "../src/components/TintPicker";
import {
  GlassMenu,
  GlassMenuItem,
  GlassMenuPopup,
  GlassMenuSubmenu,
  GlassMenuSubmenuPopup,
  GlassMenuSubmenuTrigger,
  GlassMenuTrigger,
  GlassMenuActions,
} from "../../../packages/liquid-glass/src/react/menu";
import { GlassButton } from "../../../packages/liquid-glass/src/react/button";

// Exercise the current workspace sources even before the first package build.
vi.mock("@moerat/liquid-glass/react", () => import("../../../packages/liquid-glass/src/react"));

beforeAll(() => {
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    __UI_SDK_STRICT__: true,
    matchMedia: () => ({ matches: true }),
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  });
  Object.assign(HTMLElement.prototype, { showPopover() {}, hidePopover() {} });
  Object.assign(Element.prototype, {
    getAnimations: () => [],
    scrollIntoView() {},
    checkVisibility: () => true,
  });
  Object.assign(document, { elementFromPoint: () => null, elementsFromPoint: () => [] });
});
let root: ReturnType<typeof createRoot>;
function mount(element: React.ReactNode) {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root.render(element));
}
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
});
const key = (name: string) =>
  act(() => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }),
    );
  });
const active = () => document.activeElement?.textContent;
const agent = createAgent();
test("tint can be found by name and changed through the UI SDK", async () => {
  function App() {
    const [value, setValue] = useState("#0066d6");
    return <TintPicker value={value} initial="#0066d6" onChange={setValue} />;
  }
  mount(<App />);
  const controls = agent.snapshot().filter((entry) => !entry.offPage && entry.component !== "more");
  for (const control of controls) expect(control.label).toBeTruthy();
  expect(controls.map((c) => c.label)).toEqual(
    expect.arrayContaining(["Tint color", "Choose tint color, #0066D6"]),
  );
  let request: ReturnType<typeof agent.act>;
  act(() => {
    request = agent.act({ steps: [{ ref: "Tint color", action: "setValue", args: ["#ff3b30"] }] });
  });
  const result = await request!;
  expect(result.ok, result.error?.message).toBe(true);
  expect(document.querySelector(".pg-color-trigger")?.textContent).toBe("#FF3B30");
  act(() => document.querySelector<HTMLButtonElement>(".pg-reset")!.click());
  expect(document.querySelector(".pg-color-trigger")?.textContent).toBe("#0066D6");
});
test("a nested menu restores focus and supports typeahead, checkable items and action groups", () => {
  const calls: string[] = [];
  mount(
    <GlassMenu>
      <GlassMenuTrigger>Options</GlassMenuTrigger>
      <GlassMenuPopup>
        <GlassMenuItem disabled onClick={() => calls.push("Disabled")}>
          Disabled
        </GlassMenuItem>
        <GlassMenuItem
          role="menuitemcheckbox"
          checked
          closeOnSelect={false}
          onSelect={() => calls.push("Pin")}
        >
          Pin
        </GlassMenuItem>
        <GlassMenuSubmenu>
          <GlassMenuSubmenuTrigger>Sort</GlassMenuSubmenuTrigger>
          <GlassMenuSubmenuPopup>
            <GlassMenuItem role="menuitemradio" checked>
              Name
            </GlassMenuItem>
            <GlassMenuItem onSelect={() => calls.push("Date")}>Date</GlassMenuItem>
          </GlassMenuSubmenuPopup>
        </GlassMenuSubmenu>
        <GlassMenuActions aria-label="Edit">
          <GlassMenuItem>Cut</GlassMenuItem>
          <GlassMenuItem>Paste</GlassMenuItem>
        </GlassMenuActions>
      </GlassMenuPopup>
    </GlassMenu>,
  );
  const trigger = document.querySelector("button")!;
  trigger.focus();
  key("ArrowDown");
  act(() => document.querySelector<HTMLElement>('[aria-disabled="true"]')!.click());
  expect(calls).toEqual([]);
  expect(active()).toBe("Pin");
  expect(document.activeElement?.getAttribute("aria-checked")).toBe("true");
  key(" ");
  expect(calls).toEqual(["Pin"]);
  key("End");
  expect(active()).toBe("Paste");
  key("ArrowLeft");
  expect(active()).toBe("Cut");
  key("ArrowRight");
  expect(active()).toBe("Paste");
  key("s");
  expect(active()).toBe("Sort");
  key("ArrowRight");
  expect(active()).toBe("Name");
  key("Escape");
  expect(active()).toBe("Sort");
  key("Enter");
  key("ArrowDown");
  expect(active()).toBe("Date");
  key("Enter");
  expect(calls).toEqual(["Pin", "Date"]);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger);
  key("ArrowUp");
  expect(active()).toBe("Paste");
  key("Home");
  expect(active()).toBe("Pin");
  key("Escape");
  expect(document.activeElement).toBe(trigger);
});
test("a glass button retains native disabled and form behavior", () => {
  let count = 0;
  mount(
    <>
      <GlassButton disabled onClick={() => count++}>
        Disabled
      </GlassButton>
      <GlassButton onClick={() => count++}>Save</GlassButton>
    </>,
  );
  const buttons = document.querySelectorAll("button");
  expect(buttons[1]?.type).toBe("button");
  buttons.forEach((button) => button.click());
  expect(count).toBe(1);
});

test("the button preview and its copyable example use one glass group", () => {
  const button = REGISTRY.find((entry) => entry.id === "button")!;
  const values = { material: "clear", specular: "on" };
  mount(<button.Demo values={values} backdrop="dark" />);
  expect(document.querySelectorAll("[data-lg-group] > [data-lg-button]")).toHaveLength(3);
  expect(button.code(values)).toContain('<GlassGroup material="clear"');
});

test("the slider preview and example keep drag weight independent of step", () => {
  const slider = REGISTRY.find((entry) => entry.id === "slider")!;
  const values = { weight: "0", step: "10", color: "#0088ff" };
  mount(<slider.Demo values={values} backdrop="dark" />);
  const node = document.querySelector<HTMLElement>("[data-lg-slider]")!;
  expect(node.hasAttribute("weight")).toBe(false);
  expect(node.querySelectorAll("[data-lg-slider-ticks] span")).toHaveLength(11);
  expect(slider.code(values)).toContain("step={10} ticks weight={0}");
  expect(slider.code({ ...values, weight: "1.5" })).toContain("weight={1.5}");
  expect(slider.code({ ...values, weight: "auto" })).not.toContain("weight=");
});

test("arrow keys still navigate the library rail without a hover timer", () => {
  mount(<LibraryRail current={{ kind: "liquid-glass", id: "button" }} onNavigate={() => {}} />);
  const links = document.querySelectorAll<HTMLAnchorElement>(".lib-rail-list a");
  links[0].focus();
  key("ArrowDown");
  expect(document.activeElement).toBe(links[1]);
  key("Home");
  expect(document.activeElement).toBe(links[0]);
  key("ArrowUp");
  expect(document.activeElement).toBe(links[links.length - 1]);
});
