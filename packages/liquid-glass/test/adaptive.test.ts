import { expect, test } from "vite-plus/test";
import {
  adaptMaterial,
  initialAdapt,
  meaningfulChange,
  resolveTone,
  stepAdapt,
  tintTone,
} from "../src/core/adapt";
import { parseColor } from "../src/core/color";
import { resolveMaterial } from "../src/core/material";
import { createTelemetry } from "../src/scene/telemetry";

const control = { kind: "regular", appearance: "light", flips: true } as const;
const options = { ...control, width: 368, height: 58, tint: null };
const dusk = { luma: 0.18, bright: 0, contrast: 0.12, detail: 0 };

test("the first reading switches labels and regular glass together", () => {
  const state = { ...initialAdapt("light"), target: dusk };
  const first = stepAdapt(state, control, 1 / 60, false).state;
  expect(first.tone).toBe("dark");
  expect(first.mix).toBe(1);
  expect(first.labels).toBe(1);
  expect(resolveTone(control, { ...dusk, luma: 0.35 }, "dark")).toBe("dark");
  expect(resolveTone(control, { ...dusk, luma: 0.55 }, "dark")).toBe("light");
  expect(resolveTone({ ...control, flips: false }, dusk, "light")).toBe("light");
});

test("small changes across the tone threshold still reach the hold timer", () => {
  const before = { ...dusk, luma: 0.35 };
  const after = { ...dusk, luma: 0.33 };
  expect(meaningfulChange(control, "light", before, after)).toBe(true);
  expect(meaningfulChange(control, "dark", before, after)).toBe(false);
});

test("bright content lifts a dark control but a short flash does not", () => {
  const input = { ...control, appearance: "dark" } as const;
  const state = { ...initialAdapt("dark"), shown: dusk, target: { ...dusk, luma: 0.7 } };
  const flash = stepAdapt(state, input, 0.1, false).state;
  expect(flash.tone).toBe("dark");
  expect(flash.pending).toBe("light");
  expect(stepAdapt({ ...flash, target: dusk }, input, 0.1, false).state.pending).toBeNull();
});

test("busy backdrops soften color while preserving frost and a monotone tone curve", () => {
  for (const appearance of ["dark", "light"] as const) {
    for (const tintAmount of [0, 0.5, 1]) {
      const base = resolveMaterial({ ...options, appearance, tintAmount });
      const photo = adaptMaterial(base, dusk, appearance);
      const text = adaptMaterial(base, { ...dusk, detail: 0.5 }, appearance);
      expect(text.saturation).toBeLessThan(photo.saturation);
      expect(text.frost).toBe(photo.frost);
      expect(text.gain - 2 * text.curve).toBeGreaterThan(0);
      if (appearance === "dark") expect(photo.lift).toBeLessThanOrEqual(base.lift);
      else expect(text.lift).toBeGreaterThan(photo.lift);
    }
  }
});

test("meter subscriptions leave scene telemetry off and unsubscribe independently", () => {
  const telemetry = createTelemetry({ enabled: false });
  let draws = 0;
  const stop = telemetry.subscribeWorker((counters) => {
    draws += counters["worker.glass"]?.count ?? 0;
  });
  const batch = { "worker.glass": { count: 7, ms: 0.5 } };
  telemetry.merge(batch);
  stop();
  telemetry.merge(batch);
  expect(draws).toBe(7);
  expect(telemetry.enabled).toBe(false);
});

test("settled glass keeps its state from step to step, and moving glass gets a new one", () => {
  const settled = stepAdapt({ ...initialAdapt("light"), target: dusk }, control, 1 / 60, false);
  const next = stepAdapt(settled.state, control, 1 / 60, false);
  expect(next.state).toBe(settled.state);
  expect(next.moving).toBe(false);
  const brighter = { ...dusk, luma: 0.9 };
  const easing = stepAdapt({ ...settled.state, target: brighter }, control, 1 / 60, false);
  expect(easing.state).not.toBe(settled.state);
  expect(easing.moving).toBe(true);
  expect(easing.state.shown?.luma).toBeGreaterThan(dusk.luma);
});

test("strongly tinted glass takes the label tone its tint needs, whatever is behind it", () => {
  const bright = { luma: 0.92, bright: 0.9, contrast: 0.05, detail: 0 };
  const toneOver = (tint: string, appearance: "light" | "dark") => {
    const input = {
      kind: "regular",
      appearance,
      flips: false,
      tintTone: tintTone(parseColor(tint)),
    } as const;
    const first = stepAdapt({ ...initialAdapt(appearance), target: bright }, input, 1 / 60, false);
    return first.state;
  };
  for (const tint of ["#0088ffb3", "#111111b3", "#ff3b30b3", "#af52deb3", "#ff2d55b3"]) {
    expect(toneOver(tint, "light")).toMatchObject({ tone: "dark", labels: 1, mix: 0 });
  }
  // A pale strong tint keeps dark labels on dark glass; a faint tint leaves the appearance's.
  expect(toneOver("#ffffffb3", "dark").tone).toBe("light");
  expect(toneOver("#0088ff40", "light").tone).toBe("light");
  expect(toneOver("#0088ff40", "dark").tone).toBe("dark");
});
