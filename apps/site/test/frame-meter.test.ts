// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vite-plus/test";
import { createTelemetry } from "../../../packages/liquid-glass/src/scene/telemetry";
import { measureMotion } from "../src/components/measure-motion";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

function harness() {
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "performance",
      "requestAnimationFrame",
      "cancelAnimationFrame",
    ],
  });
  const root = document.body.appendChild(document.createElement("section"));
  const telemetry = createTelemetry({ enabled: false });
  const scene = {
    root,
    telemetry,
    surfaceOf: (target: HTMLElement) => (target.hasAttribute("data-lg-surface") ? { id: 5 } : null),
  };
  const report = vi.fn();
  const stop = measureMotion(scene, "Popover", report);
  return { root, telemetry, report, stop };
}

test("the first 300 ms of a replacement counts only the popup's own redraws by worker time", async () => {
  const { root, telemetry, report, stop } = harness();
  const popup = document.createElement("div");
  popup.setAttribute("data-lg-popover", "");
  popup.setAttribute("data-fps-replace", "");
  root.appendChild(popup);
  await Promise.resolve();
  expect(telemetry.tracing).toBe(true);
  expect(telemetry.workerWanted).toBe(false);
  popup.setAttribute("data-lg-surface", "");
  vi.advanceTimersByTime(310);
  telemetry.frame(-1, [5]);
  for (let i = 0; i < 9; i++) {
    telemetry.frame(10 + i * 33, [7]);
    telemetry.frame(20 + i * 33, [5, 7]);
  }
  telemetry.frame(300, [5]);
  vi.advanceTimersByTime(50);
  expect(report).toHaveBeenCalledExactlyOnceWith({
    label: "Replace open",
    page: 60,
    glass: 30,
    first: 20,
    gap: 33,
    layer: false,
  });
  expect(telemetry.tracing).toBe(false);
  stop();
});

test("a fold samples the bar from the toggle change, independently of tab input", async () => {
  const { root, telemetry, report, stop } = harness();
  root.innerHTML =
    '<button class="demo-toggle-bar" data-lg-surface></button><div data-lg-tabbar data-lg-surface data-fps-fold="Expand"></div>';
  const bar = root.querySelector<HTMLElement>("[data-lg-tabbar]")!;
  root.querySelector("button")!.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  expect(telemetry.tracing).toBe(false);
  bar.dataset.fpsFold = "Minimize";
  await Promise.resolve();
  telemetry.frame(6, [3]);
  telemetry.frame(10, [5]);
  vi.advanceTimersByTime(360);
  expect(report).toHaveBeenCalledWith(expect.objectContaining({ label: "Minimize", first: 10 }));
  bar.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  telemetry.frame(370, [5]);
  vi.advanceTimersByTime(360);
  expect(report).toHaveBeenLastCalledWith(
    expect.objectContaining({ label: "Tab input", first: 10 }),
  );
  stop();
});

test("a slow first draw is reported separately from pauses during motion", async () => {
  const { root, telemetry, report, stop } = harness();
  const popup = document.createElement("div");
  popup.setAttribute("data-lg-popover", "");
  popup.setAttribute("data-lg-surface", "");
  root.appendChild(popup);
  await Promise.resolve();
  for (const at of [59, 76, 92, 109]) telemetry.frame(at, [5]);
  vi.advanceTimersByTime(360);
  expect(report).toHaveBeenCalledWith(expect.objectContaining({ first: 59, gap: 17 }));
  stop();
});

test("browser layer animation is identified even with a single glass draw", async () => {
  const { root, telemetry, report, stop } = harness();
  const popup = document.createElement("div");
  popup.setAttribute("data-lg-popover", "");
  popup.setAttribute("data-lg-surface", "");
  Object.assign(popup, { getAnimations: () => [{ id: "lg-panel" }] });
  root.appendChild(popup);
  await Promise.resolve();
  telemetry.frame(20, [5]);
  vi.advanceTimersByTime(360);
  expect(report).toHaveBeenCalledWith(
    expect.objectContaining({ label: "Popover open", layer: true, first: 20, gap: null }),
  );
  popup.setAttribute("inert", "");
  await Promise.resolve();
  expect(telemetry.tracing).toBe(true);
  stop();
  expect(telemetry.tracing).toBe(false);
  vi.advanceTimersByTime(400);
  expect(report).toHaveBeenCalledOnce();
});

test("tapping the input pad samples the slider lens and cancels on backgrounding", () => {
  const { root, telemetry, report, stop } = harness();
  root.innerHTML =
    "<div data-lg-slider><div data-lg-surface></div><div data-lg-ignore></div></div>";
  const press = () =>
    root
      .querySelector("[data-lg-ignore]")!
      .dispatchEvent(new Event("pointerdown", { bubbles: true }));
  press();
  for (let i = 0; i < 36; i++) telemetry.frame(5 + (i * 1000) / 120, [5]);
  vi.advanceTimersByTime(360);
  expect(report).toHaveBeenCalledWith(expect.objectContaining({ label: "Slider", glass: 120 }));
  press();
  document.dispatchEvent(new Event("visibilitychange"));
  expect(telemetry.tracing).toBe(false);
  stop();
});
