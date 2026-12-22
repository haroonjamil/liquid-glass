import { useRef } from "react";
import { createSpring, springSet, springTo, stepSpring } from "../core/spring";
import { forecastSprings, lookAhead, type Ahead } from "../scene/ios/forecast";
import { prefersReducedMotion, runMotion, useGlassScene, useIsomorphicLayoutEffect } from "./hooks";

/** Retarget from the current presentation, keeping the spring velocity on reversal. */
export function useGlassTransition(
  open: boolean,
  initial: boolean,
  /** `ahead` plans the rest of the transition on iOS (see `GlassScene.glide`). */
  draw: (progress: number, ahead?: Ahead<number>) => void,
  {
    enabled = true,
    onRest,
    openResponse = 0.38,
    openDamping = 0.82,
    closeResponse = 0.28,
    movesLayout = true,
  }: {
    enabled?: boolean;
    onRest?: () => void;
    openResponse?: number;
    openDamping?: number;
    closeResponse?: number;
    /** Whether `draw` moves any glass element's box, rather than only shapes and clips. */
    movesLayout?: boolean;
  } = {},
) {
  const scene = useGlassScene();
  const spring = useRef(createSpring(Number(initial)));
  const render = useRef(draw);
  const finish = useRef(onRest);
  useIsomorphicLayoutEffect(() => {
    render.current = draw;
    finish.current = onRest;
  });
  useIsomorphicLayoutEffect(() => {
    const state = spring.current;
    const target = Number(open);
    if (!enabled) {
      // Another transition owns the surface. Resume at rest if it hands back mid-open.
      springSet(state, target);
      return;
    }
    if (prefersReducedMotion() || (!state.active && state.value === target)) {
      springSet(state, target);
      render.current(target);
      finish.current?.();
      return;
    }
    springTo(state, target, {
      dampingRatio: open ? openDamping : 0.94,
      response: open ? openResponse : closeResponse,
    });
    const start = performance.now();
    let last = start;
    const ahead = () =>
      scene?.controllers
        ? lookAhead(start, () => forecastSprings([state], () => state.value).map((f) => f.value))
        : undefined;
    render.current(state.value, ahead());
    return runMotion(
      scene,
      (now) => {
        const moving = stepSpring(state, Math.max(0, now - last) / 1000);
        last = Math.max(last, now);
        render.current(state.value, moving ? ahead() : undefined);
        if (!moving) finish.current?.();
        return moving;
      },
      movesLayout,
    );
  }, [enabled, open, scene, openResponse, openDamping, closeResponse, movesLayout]);
  return spring;
}
