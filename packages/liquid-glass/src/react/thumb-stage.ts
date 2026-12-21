import { useState } from "react";
import type { Shape } from "../protocol";
import type { GlassScene } from "../scene/scene";
import { useIsomorphicLayoutEffect } from "./hooks";

type Size = { width: number; height: number };

// On iOS the surface spans the travel. Measure the separate, untransformed knob
// only on resize. Its DOM box still owns focus and pointer hit testing.
export function useThumbStage(scene: GlassScene | null, initial: Size) {
  const fixed = !!scene?.controllers;
  const [knob, setKnob] = useState<HTMLElement | null>(null);
  const [size, setSize] = useState(initial);
  useIsomorphicLayoutEffect(() => {
    if (!fixed || !knob) return;
    const measure = () => {
      const width = knob.offsetWidth;
      const height = knob.offsetHeight;
      if (width && height)
        setSize((prev) =>
          prev.width === width && prev.height === height ? prev : { width, height },
        );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(knob);
    return () => observer.disconnect();
  }, [fixed, knob]);
  return { fixed, knob, setKnob, size, setSize };
}

/** Place the lens in the fixed canvas and fit the fading face to the same rect. */
export function placeThumb(
  scene: GlassScene,
  knob: HTMLElement,
  size: Size,
  shapes: Shape[],
  base: number,
  travel: number,
  playback = true,
): Shape[] {
  const rect = shapes[0]?.rect;
  const dx = rect ? rect.x + (rect.width - size.width) / 2 : 0;
  const dy = rect ? rect.y + (rect.height - size.height) / 2 : 0;
  const scale = rect ? ` scale(${rect.width / size.width},${rect.height / size.height})` : "";
  const transform = `translate3d(${travel + dx}px,${dy}px,0)${scale}`;
  if (playback) scene.glide(knob, { transform });
  else {
    scene.glide(knob, null);
    knob.style.transform = transform;
  }
  return shapes.map((shape) => ({
    ...shape,
    rect: { ...shape.rect, x: shape.rect.x + base + travel },
  }));
}

/** Same end easing as the CSS clamp on the fill, expressed in unscaled track pixels. */
export function sliderFill(travel: number, half: number, fraction: number): number {
  const effective = half * Math.min(1, fraction / 0.02, (1 - fraction) / 0.02);
  return effective + fraction * (travel + 2 * (half - effective));
}
