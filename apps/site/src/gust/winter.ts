import { fly, hop, landAt, mix, resting, scatter, smooth, TAU, vary } from "./flight";
import type { Flight } from "./flight";
import type { Color, Piece, Point, Season, Stage } from "./season";
import { DRIFT, FERN, HALF, heap, PLATE, POWDER, snow, STAR, TALL } from "./snow";

// White on a white page is only its shade, so these are the cool side of the snow. The side
// toward the light goes almost to white.
const COLORS: readonly Color[] = [
  [0.52, 0.65, 0.76],
  [0.5, 0.61, 0.73],
  [0.58, 0.69, 0.8],
  [0.54, 0.63, 0.74],
];

interface Powder {
  readonly size: number;
  /** How white it is. */
  readonly tint: number;
  /** It's drawn out along the way it came in this many seconds, as a camera would catch it. */
  readonly shutter?: number;
  /** How much of its size it still has to grow into. */
  readonly swell?: number;
}

/** A clump of powder. Every one has the same slight sway, and is turned its own way. */
function powder(
  i: number,
  of: Powder,
  flight: Omit<Flight, "sway" | "beat" | "phase" | "heading">,
): Piece {
  const { size, tint, shutter = 0.018, swell = 0 } = of;
  const [r, g, b] = COLORS[i % COLORS.length]!;
  const motion = fly({
    ...flight,
    sway: vary(i, 1, [5, 14]),
    beat: vary(i, 2, [1.4, 2.4]),
    phase: vary(i, 3, [0, TAU]),
    heading: vary(i, 9, [0, TAU]),
  });
  return {
    shape: POWDER,
    color: [mix(r, 1, tint), mix(g, 1, tint), mix(b, 1, tint)],
    size,
    pose(time) {
      const now = motion(time);
      if (!now) return null;
      const before = motion(Math.max(time - shutter, flight.delay))!;
      const [dx, dy] = [now.x - before.x, now.y - before.y];
      const travel = Math.max(Math.hypot(dx, dy), 1e-6);
      const stretch = travel / (0.9 * size);
      const elapsed = time - flight.delay;
      const grown = 1 - swell * Math.exp(-elapsed / 0.3);
      return {
        x: now.x - dx / 2,
        y: now.y - dy / 2,
        turn: now.turn.map(([x, y, z]) => {
          const along = (stretch * (x * dx + y * dy)) / travel ** 2;
          return [(x + along * dx) * grown, (y + along * dy) * grown, z * grown];
        }),
        alpha: (now.alpha * smooth(elapsed / 0.1)) / (1 + stretch) ** 0.6,
      };
    },
  };
}

const WIND: Point = [Math.cos(0.42), Math.sin(0.42)];
const downwind = ([x, y]: Point, distance: number): Point => [
  x + WIND[0] * distance,
  y + WIND[1] * distance,
];
/** How far the wind has blown something of this size from the edge of the window. */
const blown = ([x, y]: Point, size: number) =>
  Math.max(0, Math.min((x + size) / WIND[0], (y + size) / WIND[1]));

/** How near a flake is to the viewer. Ranges are scattered over. */
const DEPTHS = {
  /** Blown right past the viewer's face and on out of the window. */
  near: { size: [40, 80], alpha: 0.34, shutter: 0.05, fall: [130, 130] },
  middle: { size: [10, 16], alpha: 1, shutter: 0.018, fall: [60, 95] },
  far: { size: [5.5, 8], alpha: 1, shutter: 0.018, fall: [38, 60] },
} as const;

/** Snow blows in across the whole window, then comes down wherever the wind leaves it. */
function thrown({ width, height, left, right }: Stage): Piece[] {
  const narrow = right - left < 500;
  const near = narrow ? 4 : 7;
  const gone = 1.7 * Math.max(width, 900);
  const count = Math.round(Math.min(150, Math.max(46, (width * height) / 13500)));
  const flurry = Array.from({ length: count }, (_, i) => {
    const depth = DEPTHS[i < near ? "near" : i % 5 < 2 ? "middle" : "far"];
    const { alpha, shutter } = depth;
    const size = vary(i, 4, depth.size);
    // Some of it hangs just above the window, so it keeps snowing from the top.
    const spot: Point = [vary(i, 5, [0.02, 0.98]) * width, vary(i, 6, [-80, height * 0.9])];
    return powder(
      i,
      { size, tint: 0.18, shutter },
      {
        alpha,
        delay: 0.02 + (i < near ? 0.3 : 0.5) * scatter(i, 7),
        from: downwind(spot, -blown(spot, size)),
        hang: i < near ? downwind(spot, (gone - spot[0]) / WIND[0]) : spot,
        fall: vary(i, 8, depth.fall),
      },
    );
  });

  const few = narrow ? 5 : 9;
  const crystals = Array.from({ length: few }, (_, i) => {
    const size = vary(i, 11, [20, 40]);
    const lane = ((i * 4) % few) / (few - 1);
    const hang: Point = [mix(0.12, 0.95, lane) * width, vary(i, 13, [0, 0.8]) * height];
    return {
      // Fine branches need room.
      shape: size < 26 ? [PLATE, STAR][i % 2]! : [FERN, PLATE, STAR][i % 3]!,
      color: COLORS[i % COLORS.length]!,
      size,
      pose: fly({
        delay: 0.05 + 0.4 * scatter(i, 14),
        from: downwind(hang, -blown(hang, size)),
        hang,
        fall: vary(i, 15, [60, 95]),
        sway: vary(i, 16, [10, 24]),
        beat: vary(i, 17, [1.6, 2.4]),
        phase: vary(i, 18, [0, TAU]),
        lean: 0.2,
        rolls: scatter(i, 22) < 0.5 ? -1 : 1,
        pitch: vary(i, 20, [0.1, 0.6]),
        heading: vary(i, 21, [0, TAU]),
        spin: vary(i, 19, [-0.6, 0.6]),
      }),
    };
  });
  return [...flurry, ...crystals];
}

/** A small drift on the hairline, as `full` as it is at a given time. */
function drift(stage: Stage, full: (time: number) => number): Piece {
  return {
    shape: DRIFT,
    color: [0.75, 0.84, 0.92],
    size: HALF * 1.2,
    pose(time) {
      const t = full(time);
      return {
        x: resting(stage),
        y: stage.rule - t * HALF,
        turn: [
          [mix(0.6, 1, t), 0, 0],
          [0, t, 0],
          [0, 0, 1],
        ],
        alpha: t > 0 ? 1 : 0,
      };
    },
  };
}

/** The crystal that stays, standing in the drift. */
const LAST = { shape: FERN, color: COLORS[0]!, size: 34 };

function landing(stage: Stage): Flight {
  return landAt([resting(stage) + 3, stage.rule - 18], {
    delay: 0.3,
    from: [stage.left - (stage.right - stage.left) * 0.1, -60],
    fall: 58,
    sway: 40,
    beat: 2.6,
    phase: 4,
    lean: 0.5,
    rolls: 2,
    pitch: 0.3,
    heading: 0.2,
    landing: 2.5,
    until: Infinity,
  });
}

/** Spreads pieces over the drift, from one foot at -1 to the other at 1. */
const spread = (i: number) => ((i * 0.618) % 1) * 2 - 1;

function landed(stage: Stage): Piece[] {
  const x = resting(stage);
  const grains = Array.from({ length: 10 }, (_, i) => {
    const size = vary(i, 34, [4, 6.5]);
    const v = spread(i) * 0.8;
    const air = mix(0.9, 3, i / 9);
    return powder(
      i,
      { size, tint: 0.3 },
      landAt([x + v * HALF, stage.rule - size * 0.3 - heap(v) * TALL * (i / 10)], {
        delay: 0.1,
        from: [x - vary(i, 37, [380, 760]), -vary(i, 38, [30, 230])],
        fall: vary(i, 33, [62, 84]),
        landing: air,
        // From then on it's part of the drift.
        until: 0.1 + air + 0.15,
        fade: 0.15,
      }),
    );
  });
  const growing = (time: number) => smooth((time - 1.1) / 2.1);
  return [...grains, { ...LAST, pose: fly(landing(stage)) }, drift(stage, growing)];
}

/** The drift goes up in a puff of powder and mist, and the crystal hops off. */
function brushed(stage: Stage, direction: 1 | -1): Piece[] {
  const x = resting(stage);
  const puff = Array.from({ length: 84 }, (_, i) => {
    const mist = i % 7 === 0;
    const v = spread(i) * (mist ? 0.6 : 0.85);
    const from: Point = [x + v * HALF, stage.rule - 2 - heap(v) * TALL * 0.8 * scatter(i, 51)];
    const pushed = mix(10, 170, scatter(i, 53) ** 1.3);
    const lifted = vary(i, 55, mist ? [12, 46] : [6, 74]) * (1 - 0.45 * Math.abs(v));
    const until = vary(i, 54, mist ? [0.5, 1.1] : [0.5, 1.8]);
    return powder(
      i,
      mist
        ? { size: vary(i, 52, [30, 60]), tint: 0.2, swell: 0.65 }
        : { size: mix(3.5, 8.5, scatter(i, 52) ** 2), tint: 0.45 },
      {
        alpha: mist ? 0.22 : 1,
        delay: 0,
        from,
        hang: [from[0] + direction * pushed, from[1] - lifted],
        fall: mist ? 24 : vary(i, 56, [50, 130]),
        until,
        fade: until * 0.65,
      },
    );
  });
  const sinking = (time: number) => 1 - smooth(time / 0.3);
  const crystal = { ...LAST, pose: fly(hop(landing(stage), direction, 90)) };
  return [drift(stage, sinking), ...puff, crystal];
}

/** Light mode: snow, with a small drift of it left on the hairline. */
export const winter: Season = {
  look: snow,
  thrown,
  landed,
  brushed,
  room: { width: 104, height: 44 },
};
