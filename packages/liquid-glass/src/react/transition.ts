import { useRef } from "react";
import { createSpring, springSet, springTo, stepSpring } from "../core/spring";
import { prefersReducedMotion, runMotion, useGlassScene, useIsomorphicLayoutEffect } from "./hooks";

/** Retarget from the current presentation, keeping the spring velocity on reversal. */
export function useGlassTransition(
  open: boolean,
  initial: boolean,
  draw: (progress: number) => void,
  {
    enabled = true,
    onRest,
    openResponse = 0.38,
    openDamping = 0.82,
    closeResponse = 0.28,
  }: {
    enabled?: boolean;
    onRest?: () => void;
    openResponse?: number;
    openDamping?: number;
    closeResponse?: number;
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
    render.current(state.value);
    let last = performance.now();
    return runMotion(
      scene,
      (now) => {
        const moving = stepSpring(state, Math.max(0, now - last) / 1000);
        last = Math.max(last, now);
        render.current(state.value);
        if (!moving) finish.current?.();
        return moving;
      },
      true,
    );
  }, [enabled, open, scene, openResponse, openDamping, closeResponse]);
  return spring;
}
