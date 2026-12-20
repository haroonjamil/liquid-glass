import { describe, expect, test } from "vite-plus/test";
import { autumn } from "../src/gust/autumn";
import { GUST_SECONDS } from "../src/gust/season";
import type { Piece, Stage } from "../src/gust/season";
import { winter } from "../src/gust/winter";

const SCREENS: Record<string, Stage> = {
  phone: { width: 390, height: 844, left: 20, right: 370, rule: 70 },
  laptop: { width: 1440, height: 900, left: 445, right: 995, rule: 110 },
  ultrawide: { width: 3440, height: 1440, left: 1445, right: 1995, rule: 110 },
};

const FRAMES = Array.from({ length: GUST_SECONDS * 60 + 1 }, (_, i) => i / 60);
const visible = (piece: Piece, time: number) => {
  const pose = piece.pose(time);
  return pose?.alpha ? pose : null;
};

describe.each(Object.entries({ autumn, winter }))("%s", (_name, season) => {
  describe.each(Object.entries(SCREENS))("on a %s", (_screen, stage) => {
    const inside = ({ x, y }: { x: number; y: number }) =>
      x > 0 && x < stage.width && y > 0 && y < stage.height;
    const landed = season.landed(stage);
    const resting = landed.filter((piece) => visible(piece, GUST_SECONDS));

    test("everything thrown crosses the window and is gone by the end", () => {
      for (const piece of season.thrown(stage)) {
        const poses = FRAMES.map((time) => visible(piece, time)).filter((pose) => pose !== null);
        expect(poses.some(inside)).toBe(true);
        expect(visible(piece, GUST_SECONDS)).toBeNull();
      }
    });

    test("something comes down on the hairline, never through it, and stays", () => {
      expect(resting.length).toBeGreaterThan(0);
      for (const piece of landed) {
        for (const time of FRAMES)
          expect(visible(piece, time)?.y ?? 0).toBeLessThanOrEqual(stage.rule);
      }
      for (const piece of resting) {
        const pose = piece.pose(GUST_SECONDS)!;
        expect(pose.x).toBeGreaterThan(stage.left);
        expect(pose.x).toBeLessThan(stage.right);
        expect(piece.pose(GUST_SECONDS * 10)).toMatchObject({ x: pose.x, y: pose.y });
      }
    });

    test.each([1, -1] as const)("brushed off from where it lay, going %i", (direction) => {
      const brushed = season.brushed(stage, direction);
      for (const piece of resting) {
        const pose = piece.pose(GUST_SECONDS)!;
        const same = brushed.find(({ shape }) => shape === piece.shape)!.pose(0)!;
        expect(same.x).toBeCloseTo(pose.x, 5);
        expect(same.y).toBeCloseTo(pose.y, 5);
        expect(same.turn.flat()).toEqual(pose.turn.flat().map((value) => expect.closeTo(value, 3)));
      }
      for (const piece of brushed) {
        const [before, after] = [piece.pose(0)!, visible(piece, 0.4)];
        if (after) expect(Math.sign(after.x - before.x)).toBe(direction);
        expect(visible(piece, GUST_SECONDS)).toBeNull();
      }
    });
  });
});
