// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test } from "vite-plus/test";
import { createStage } from "../src/examples/spring";

interface Played {
  frames: Keyframe[];
  duration: number;
  currentTime: number;
  onfinish: (() => void) | null;
  cancelled: boolean;
}

let played: Played[] = [];
beforeEach(() => {
  played = [];
  Object.assign(globalThis, { matchMedia: () => ({ matches: false }) });
  Object.assign(Element.prototype, {
    animate(frames: Keyframe[], { duration }: { duration: number }) {
      const one: Played & { cancel(): void } = {
        frames,
        duration,
        currentTime: 0,
        onfinish: null,
        cancelled: false,
        cancel: () => void (one.cancelled = true),
      };
      played.push(one);
      return one;
    },
  });
});
afterEach(() => document.body.replaceChildren());

const SPRING = { damping: 1, response: 0.4 };
const settle = () => new Promise((resolve) => setTimeout(resolve));
const x = (frame: Keyframe | undefined) =>
  Number(/translateX\((.*)px\)/.exec(String(frame?.transform))?.[1]);

function mount() {
  const el = document.body.appendChild(document.createElement("div"));
  const stage = createStage({ x: 0, fade: 1 }, (now) => [
    [el, { transform: `translateX(${now.x}px)`, opacity: now.fade }],
  ]);
  return { el, stage };
}

test("follows a finger at once, without an animation", () => {
  const { el, stage } = mount();
  stage.set({ x: 40 });
  expect(el.style.transform).toBe("translateX(40px)");
  expect(stage.now()).toEqual({ x: 40, fade: 1 });
  expect(played).toHaveLength(0);
});

test("springs set off together play as one animation, and rest where they end", async () => {
  const { el, stage } = mount();
  let arrived = false;
  void stage.to({ x: 100 }, SPRING).then(() => (arrived = true));
  void stage.to({ fade: 0 }, { damping: 0.8, response: 0.3 });
  await settle();
  expect(played).toHaveLength(1);
  const { frames, duration } = played[0]!;
  expect(x(frames[0])).toBe(0);
  expect(x(frames.at(-1))).toBe(100);
  expect(frames.at(-1)!.opacity).toBe(0);
  expect(duration / (frames.length - 1)).toBeCloseTo(1000 / 120);
  expect(el.style.transform).toBe("translateX(100px)");
  expect(arrived).toBe(false);
  played[0]!.onfinish!();
  await settle();
  expect(arrived).toBe(true);
  expect(stage.now()).toEqual({ x: 100, fade: 0 });
});

test("a new target takes over from where the spring is, at the speed it has", async () => {
  const { stage } = mount();
  let arrived = false;
  void stage.to({ x: 100 }, SPRING).then(() => (arrived = true));
  await settle();
  const first = played[0]!;
  first.currentTime = 100;
  const here = stage.now().x;
  expect(here).toBeGreaterThan(10);
  expect(here).toBeLessThan(90);
  void stage.to({ x: 0 }, SPRING);
  await settle();
  const second = played[1]!;
  expect(first.cancelled).toBe(true);
  expect(x(second.frames[0])).toBeCloseTo(here, 3);
  // It carries on forward for a moment before it turns round.
  expect(x(second.frames[1])).toBeGreaterThan(here);
  second.onfinish!();
  await settle();
  expect(arrived).toBe(false);
  expect(stage.now().x).toBe(0);
});

test("a finger that catches it stops it there", async () => {
  const { el, stage } = mount();
  void stage.to({ x: 100 }, SPRING);
  await settle();
  played[0]!.currentTime = 80;
  const caught = stage.now().x;
  stage.set({ x: caught });
  expect(played[0]!.cancelled).toBe(true);
  expect(x({ transform: el.style.transform })).toBeCloseTo(caught, 2);
  await settle();
  expect(played).toHaveLength(1);
});
