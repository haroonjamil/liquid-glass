import { fly, hop, landAt, resting, scatter, TAU, vary } from "./flight";
import type { Flight } from "./flight";
import { BEECH, leaves, MAPLE } from "./leaves";
import type { Piece, Point, Season, Stage } from "./season";

// Ember, copper, flame and rust, from the library's autumn photo.
const COLORS = [
  [0.81, 0.36, 0.22],
  [0.72, 0.44, 0.21],
  [0.86, 0.45, 0.24],
  [0.6, 0.25, 0.19],
] as const;

/**
 * How near a leaf is to the viewer. Ranges are scattered over. `carry` is how far the gust
 * takes it, as a share of the way to the far corner; past 1 it leaves with the wind.
 */
const DEPTHS = {
  /** Passing close by: large, in shadow, out of focus and gone early. */
  near: {
    size: [180, 180],
    blur: 12,
    alpha: 0.85,
    light: 0.65,
    carry: [1.15, 1.15],
    fall: [160, 160],
    sway: [30, 30],
    pitch: [0.3, 0.3],
    rolls: [0, 0],
  },
  middle: {
    size: [36, 50],
    blur: 0,
    alpha: 1,
    light: 1,
    carry: [0.6, 0.98],
    fall: [130, 190],
    sway: [22, 40],
    pitch: [0.3, 0.9],
    rolls: [-1, 2],
  },
  far: {
    size: [20, 26],
    blur: 1.2,
    alpha: 0.8,
    light: 1,
    carry: [0.6, 0.98],
    fall: [90, 130],
    sway: [13, 24],
    pitch: [0.3, 0.9],
    rolls: [-1, 2],
  },
} as const;

/** Every leaf swings at the same pace and tips over just as far. */
const FLUTTER = { beat: 3.7, lean: 0.6 };

/**
 * The leaves come in over the top left corner of the column, so they reach the text at once
 * on any screen, and fan out toward the bottom right, where the page is empty.
 */
function thrown(stage: Stage): Piece[] {
  const column = stage.right - stage.left;
  const narrow = column < 500;
  const count = narrow ? 9 : 13;
  const source: Point = [stage.left - column * 0.12, -50];
  const toCorner: Point = [stage.width - source[0], stage.height - source[1]];
  const reach = Math.min(Math.hypot(...toCorner), 1500);
  const aim = Math.atan2(toCorner[1], toCorner[0]);

  return Array.from({ length: count }, (_, i) => {
    const depth = DEPTHS[i < 2 ? "near" : i % 3 === 0 ? "far" : "middle"];
    // Every leaf gets its own lane of the fan, shuffled so neighbors don't leave together.
    const lane = i < 2 ? i * 0.5 - 0.1 : ((i * 5) % (count - 2)) / (count - 3) - 0.5;
    const angle = aim + lane * 0.72;
    const distance = reach * vary(i + 1, 0, depth.carry);
    const size = vary(i + 1, 1, depth.size) * (narrow ? 0.7 : 1);
    const [r, g, b] = COLORS[i % COLORS.length]!;
    return {
      shape: i % 4 === 3 ? BEECH : MAPLE,
      color: [r * depth.light, g * depth.light, b * depth.light],
      size,
      blur: depth.blur * (narrow ? 0.7 : 1),
      pose: fly({
        ...FLUTTER,
        alpha: depth.alpha,
        delay: i < 2 ? i * 0.14 : 0.06 + (i / count) * 0.42,
        from: [source[0] + column * vary(i + 1, 3, [-0.15, 0.42]), source[1] - size / 2],
        hang: [source[0] + Math.cos(angle) * distance, source[1] + Math.sin(angle) * distance],
        fall: vary(i + 1, 4, depth.fall),
        sway: vary(i + 1, 5, depth.sway),
        phase: vary(i + 1, 6, [0, TAU]),
        rolls: depth.rolls[scatter(i + 1, 7) < 0.5 ? 0 : 1],
        pitch: vary(i + 1, 8, depth.pitch),
        heading: vary(i + 1, 9, [0, TAU]),
      }),
    };
  });
}

/** The one that stays. It's carried along the header, then swings down onto the hairline. */
const LAST = { shape: MAPLE, color: COLORS[2], size: 28 };

function landing(stage: Stage): Flight {
  return landAt([resting(stage), stage.rule - LAST.size * 0.16], {
    ...FLUTTER,
    delay: 0.3,
    from: [stage.left - (stage.right - stage.left) * 0.1, -60],
    fall: 60,
    sway: 54,
    phase: 4,
    rolls: 2,
    pitch: 0.78,
    heading: 5.5,
    landing: 2.5,
    until: Infinity,
  });
}

/** Dark mode: dry leaves in ember and copper. */
export const autumn: Season = {
  look: leaves,
  thrown,
  landed: (stage) => [{ ...LAST, pose: fly(landing(stage)) }],
  brushed: (stage, direction) => [{ ...LAST, pose: fly(hop(landing(stage), direction, 170)) }],
  room: { width: 40, height: 32 },
};
