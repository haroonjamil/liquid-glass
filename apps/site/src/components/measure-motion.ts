import type { GlassSceneHandle } from "@moerat/liquid-glass/react";

// Use the same short window for both popover modes. Long reporting intervals
// dilute an entrance with idle time and can combine it with the next dismissal.
const windowMs = 300;
const panelSelector = "[data-lg-popover],[data-lg-menu-popup],[data-lg-dialog-popup]";

export interface Reading {
  label: string;
  page: number;
  glass: number;
  first: number | null;
  gap: number | null;
  layer: boolean;
}

export function measureMotion(
  scene: Pick<GlassSceneHandle, "root" | "telemetry"> & {
    surfaceOf(target: HTMLElement): { readonly id: number } | null;
  },
  demo: string,
  report: (reading: Reading) => void,
) {
  const { root, telemetry } = scene;
  let stop: (() => void) | undefined;

  const sample = (target: HTMLElement, label: string) => {
    stop?.();
    const start = performance.now();
    const end = start + windowMs;
    let id = scene.surfaceOf(target)?.id;
    let page = 0;
    let glass = 0;
    let first: number | null = null;
    let previous = start;
    let gap = 0;
    // WebKit can interpolate a finished layer without another worker draw.
    const layer = target.getAnimations?.().some((a) => a.id === "lg-panel") ?? false;
    const unsubscribe = telemetry.subscribeFrames((at, redrawn) => {
      if (at < start || at >= end) return;
      id ??= scene.surfaceOf(target)?.id;
      if (id === undefined || !redrawn.includes(id)) return;
      if (first === null) first = Math.round(at - start);
      else gap = Math.max(gap, at - previous);
      previous = at;
      glass++;
    });

    const tick = () => {
      if (performance.now() >= end) return;
      page++;
      frame = requestAnimationFrame(tick);
    };
    let frame = requestAnimationFrame(tick);
    // Allow worker messages stamped before the cutoff to reach a busy page.
    const timer = window.setTimeout(() => {
      stop?.();
      if (document.hidden || id === undefined) return;
      report({
        label,
        page: Math.round((page * 1000) / windowMs),
        glass: Math.round((glass * 1000) / windowMs),
        first,
        gap: glass > 1 ? Math.round(gap) : null,
        layer,
      });
    }, windowMs + 60);
    stop = () => {
      unsubscribe();
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      stop = undefined;
    };
  };
  const panel = (node: HTMLElement) => {
    const name = node.hasAttribute("data-lg-popover")
      ? node.hasAttribute("data-fps-replace")
        ? "Replace"
        : "Popover"
      : node.hasAttribute("data-lg-menu-stacked") || node.hasAttribute("data-fps-submenu")
        ? "Submenu"
        : node.hasAttribute("data-lg-menu-popup")
          ? node.hasAttribute("data-lg-select-popup")
            ? "Select"
            : "Menu"
          : demo;
    sample(node, name + (node.hasAttribute("inert") ? " close" : " open"));
  };
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.attributeName === "data-fps-fold" && record.target instanceof HTMLElement) {
        const label = record.target.dataset.fpsFold;
        if (label) sample(record.target, label);
        continue;
      }
      if (
        record.type === "attributes" &&
        record.target instanceof HTMLElement &&
        record.target.matches(panelSelector)
      )
        panel(record.target);
      for (const node of record.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        const popup = node.matches(panelSelector)
          ? node
          : node.querySelector<HTMLElement>(panelSelector);
        if (popup) panel(popup);
      }
    }
  });
  observer.observe(root, {
    subtree: true,
    childList: true,
    attributeFilter: ["inert", "data-fps-fold"],
  });
  const press = (event: Event) => {
    if (!(event.target instanceof Element)) return;
    const control = event.target.closest("[data-lg-slider],[data-lg-switch]");
    const surface =
      control?.querySelector<HTMLElement>("[data-lg-surface]") ??
      event.target.closest<HTMLElement>("[data-lg-surface]");
    if (!surface || surface.matches(panelSelector + ",.demo-toggle-bar")) return;
    sample(
      surface,
      control
        ? control.hasAttribute("data-lg-slider")
          ? "Slider"
          : "Switch"
        : surface.hasAttribute("data-lg-tabbar")
          ? "Tab input"
          : demo,
    );
  };
  const cancel = () => stop?.();
  root.addEventListener("pointerdown", press, true);
  document.addEventListener("visibilitychange", cancel);
  return () => {
    cancel();
    observer.disconnect();
    root.removeEventListener("pointerdown", press, true);
    document.removeEventListener("visibilitychange", cancel);
  };
}
