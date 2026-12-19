// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, expect, test } from "vite-plus/test";
import {
  GlassDialog,
  GlassDialogAction,
  GlassDialogActions,
  GlassDialogClose,
  GlassDialogDescription,
  GlassDialogPopup,
  GlassDialogTitle,
  GlassDialogTrigger,
  type GlassDialogProps,
} from "../src/react/dialog";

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

function mount(element: React.ReactNode) {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(element));
  return host;
}

function DraftDialog(
  props: GlassDialogProps & {
    onConfirm?: () => void;
    onCancel?: () => void;
    closeOnConfirm?: boolean;
    contained?: boolean;
  },
) {
  const { onConfirm, onCancel, closeOnConfirm = true, contained = false, ...rest } = props;
  return (
    <GlassDialog {...rest}>
      <GlassDialogTrigger>Show Alert</GlassDialogTrigger>
      <GlassDialogPopup contained={contained}>
        <GlassDialogTitle>Save this message as a draft?</GlassDialogTitle>
        <GlassDialogDescription>
          This message has not been sent and contains unsaved changes.
        </GlassDialogDescription>
        <GlassDialogActions>
          <GlassDialogClose onClick={onCancel}>Cancel</GlassDialogClose>
          <GlassDialogAction variant="primary" closeOnClick={closeOnConfirm} onClick={onConfirm}>
            OK
          </GlassDialogAction>
        </GlassDialogActions>
      </GlassDialogPopup>
    </GlassDialog>
  );
}

const trigger = () => document.querySelector<HTMLButtonElement>("[data-lg-button]")!;
const dialogEl = () => document.querySelector<HTMLElement>("[data-lg-dialog-popup]");
const backdrop = () => document.querySelector<HTMLElement>("[data-lg-dialog-backdrop]");
const buttonNamed = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("[data-lg-dialog-action]")].find(
    (b) => b.textContent === label,
  )!;
const click = (el: HTMLElement) => act(() => el.click());
const keyOn = (target: EventTarget, key: string, shiftKey = false) =>
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }),
    );
  });

test("opens from trigger, wires ARIA title/description, focuses inside, and closes on action", () => {
  const events: string[] = [];
  mount(
    <DraftDialog
      role="alertdialog"
      onCancel={() => events.push("cancel")}
      onConfirm={() => events.push("ok")}
    />,
  );
  expect(dialogEl()).toBeNull();
  expect(trigger().getAttribute("aria-haspopup")).toBe("dialog");
  expect(trigger().getAttribute("aria-expanded")).toBe("false");

  click(trigger());
  const panel = dialogEl()!;
  expect(panel).not.toBeNull();
  expect(panel.getAttribute("role")).toBe("alertdialog");
  expect(panel.getAttribute("aria-modal")).toBe("true");
  expect(trigger().getAttribute("aria-expanded")).toBe("true");
  expect(trigger().getAttribute("aria-controls")).toBe(panel.id);

  const labelledBy = panel.getAttribute("aria-labelledby")!;
  const describedBy = panel.getAttribute("aria-describedby")!;
  expect(document.getElementById(labelledBy)?.textContent).toBe("Save this message as a draft?");
  expect(document.getElementById(describedBy)?.textContent).toContain("unsaved changes");
  expect(document.activeElement).toBe(buttonNamed("Cancel"));

  click(buttonNamed("OK"));
  expect(events).toEqual(["ok"]);
  expect(dialogEl()).toBeNull();
  expect(trigger().getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger());
});

test("traps Tab and Shift+Tab inside the dialog", () => {
  mount(<DraftDialog />);
  click(trigger());
  const cancel = buttonNamed("Cancel");
  const ok = buttonNamed("OK");
  expect(document.activeElement).toBe(cancel);

  // Shift+Tab from first wraps to last.
  keyOn(cancel, "Tab", true);
  expect(document.activeElement).toBe(ok);

  // Tab from last wraps to first.
  keyOn(ok, "Tab", false);
  expect(document.activeElement).toBe(cancel);
});

test("Escape and backdrop click dismiss when dismissible, and stay open when dismissible is false", () => {
  mount(<DraftDialog />);
  click(trigger());
  expect(dialogEl()).not.toBeNull();
  keyOn(document.activeElement!, "Escape");
  expect(dialogEl()).toBeNull();
  expect(document.activeElement).toBe(trigger());

  click(trigger());
  expect(dialogEl()).not.toBeNull();
  click(backdrop()!);
  expect(dialogEl()).toBeNull();

  act(() => root!.unmount());
  mount(<DraftDialog dismissible={false} />);
  click(trigger());
  keyOn(document.activeElement!, "Escape");
  click(backdrop()!);
  expect(dialogEl()).not.toBeNull();
  click(buttonNamed("Cancel"));
  expect(dialogEl()).toBeNull();
});

test("controlled open and closeOnClick={false} work as expected", () => {
  function Owner() {
    const [open, setOpen] = useState(false);
    const [ticks, setTicks] = useState(0);
    return (
      <>
        <DraftDialog
          open={open}
          onOpenChange={setOpen}
          closeOnConfirm={false}
          onConfirm={() => setTicks((n) => n + 1)}
        />
        <output>{ticks}</output>
      </>
    );
  }
  mount(<Owner />);
  click(trigger());
  expect(dialogEl()).not.toBeNull();
  click(buttonNamed("OK"));
  expect(document.querySelector("output")!.textContent).toBe("1");
  expect(dialogEl()).not.toBeNull();
  click(buttonNamed("Cancel"));
  expect(dialogEl()).toBeNull();
});

test("omits aria-labelledby and aria-describedby when no title or description is mounted", () => {
  mount(
    <GlassDialog defaultOpen>
      <GlassDialogPopup aria-label="Custom">
        <GlassDialogActions direction="vertical">
          <GlassDialogAction variant="destructive">Delete</GlassDialogAction>
          <GlassDialogClose>Keep</GlassDialogClose>
        </GlassDialogActions>
      </GlassDialogPopup>
    </GlassDialog>,
  );
  const panel = dialogEl()!;
  expect(panel.getAttribute("aria-label")).toBe("Custom");
  expect(panel.getAttribute("aria-labelledby")).toBeNull();
  expect(panel.getAttribute("aria-describedby")).toBeNull();
  expect(panel.querySelector("[data-lg-dialog-actions]")?.getAttribute("data-direction")).toBe(
    "vertical",
  );
  expect(panel.querySelector('[data-lg-dialog-action="destructive"]')).not.toBeNull();
});
