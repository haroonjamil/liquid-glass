import { expect, test } from "vite-plus/test";
import type { Shape } from "../src/protocol";
import { createRoomWatch, restingRoom, room } from "../src/scene/ios/room";

const size = { width: 60, height: 60 };
const body = (grown: number, dx = 0): Shape[] => [
  {
    role: "body",
    rect: { x: dx - grown, y: -grown, width: 60 + grown * 2, height: 60 + grown * 2 },
    radii: [30, 30, 30, 30],
    lift: 0,
    magnify: 1,
    alpha: 1,
    merge: 0,
    tint: null,
    light: 0,
  },
];

const rest = restingRoom(0);
const tick = 1000 / 60;

test("a press stays within the room at rest, a pull gets more when it needs it", () => {
  const watch = createRoomWatch();
  let now = 0;
  const wants = (shapes: Shape[]) => watch.wants(shapes, size, 11, rest, (now += tick));
  expect(wants(body(0))).toBe(false);
  for (const grown of [1, 2.5, 4, 5.5, 7, 8, 8.5, 8.8]) expect(wants(body(grown))).toBe(false);
  let asked = 0;
  for (let dx = 0; dx <= 60 && !asked; dx += 2) if (wants(body(8.8, dx))) asked = dx;
  // With the px of outline around a body and its shadow, it would not fit any more, nor sooner.
  const reach = asked + 8.8 + 11;
  expect(reach).toBeGreaterThan(rest.x - 5);
  expect(reach).toBeLessThan(rest.x + 2);
});

test("the room is kept until some time after it was last needed", () => {
  const watch = createRoomWatch();
  const shapes = body(0, 40);
  expect(watch.wants(shapes, size, 0, rest, 100)).toBe(true);
  // Held there it still needs it, whether or not anything changes.
  expect(watch.wants(shapes, size, 0, rest, 5000)).toBe(true);
  const back = body(0);
  expect(watch.wants(back, size, 0, rest, 5100)).toBe(true);
  expect(watch.until).toBe(5000 + room.holdMs);
  expect(watch.wants(back, size, 0, rest, watch.until - 1)).toBe(true);
  expect(watch.wants(back, size, 0, rest, watch.until)).toBe(false);
});

test("a tab bar's lens lifts in place without more room", () => {
  const bar = { width: 191, height: 62 };
  const lifted: Shape = {
    ...body(0)[0]!,
    role: "lens",
    rect: { x: -10, y: -8, width: 110, height: 78 },
    lift: 1,
  };
  const watch = createRoomWatch();
  expect(watch.wants([lifted], bar, 0, restingRoom(78), 0)).toBe(false);
  const dragged = { ...lifted, rect: { ...lifted.rect, x: -40 } };
  expect(watch.wants([dragged], bar, 0, restingRoom(78), 1000)).toBe(true);
});
