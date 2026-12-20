import { GUST_SECONDS } from "./season";
import type { Axis, Piece, Point, Stage } from "./season";

/** How the wind carries something, and how it comes down once the wind lets go. */
export interface Flight {
  readonly delay: number;
  readonly from: Point;
  /** Where the wind lets go of it. From there it flutters down. */
  readonly hang: Point;
  readonly fall: number;
  readonly sway: number;
  /** How fast it swings, in radians a second, and where in the swing it starts. */
  readonly beat: number;
  readonly phase: number;
  /** How far it tips over at the ends of a swing. */
  readonly lean?: number;
  /** Whole rolls while the wind has it, so it always ends up the way it's posed. */
  readonly rolls?: number;
  readonly pitch?: number;
  readonly heading?: number;
  readonly spin?: number;
  readonly alpha?: number;
  /** Seconds in the air before it touches down, if it does. */
  readonly landing?: number;
  /** When it's gone, and how long it takes to fade by then. */
  readonly until?: number;
  readonly fade?: number;
}

export const TAU = Math.PI * 2;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};
/** A gust: fast at once, then dying away. */
const spent = (t: number, seconds: number) => 1 - Math.exp(-t / seconds);
/** A number from 0 to 1 for each trait of each piece. It's the same on every visit, so what was
    tuned is what everyone sees. */
export const scatter = (piece: number, trait: number) => {
  const s = Math.sin(piece * 127.1 + trait * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const vary = (piece: number, trait: number, [from, to]: readonly [number, number]) =>
  mix(from, to, scatter(piece, trait));

/** Where along the hairline something comes to rest. */
export const resting = ({ left, right }: Stage) => mix(left, right, 0.735);

// The wind spends itself sideways and downward, and then things take a moment to fall.
const [ACROSS, DOWN, LOOSEN] = [0.5, 0.32, 0.9];
const fallen = (t: number) => t - LOOSEN * spent(t, LOOSEN);

export function fly(flight: Flight): Piece["pose"] {
  const { from, hang, fall, sway, lean = 0, rolls = 0, pitch = 0, heading = 0, spin = 0 } = flight;
  const { alpha = 1, landing = Infinity, until = GUST_SECONDS, fade = 1 } = flight;

  return (time) => {
    const elapsed = time - flight.delay;
    if (elapsed < 0) return null;
    const t = Math.min(elapsed, landing);

    // Once the wind lets go it swings like a pendulum, lowest in the middle and tipped up at
    // the ends. What lands runs out of swing and spin just as it arrives.
    const settle = smooth((landing - t) / 0.75);
    const loose = spent(t, LOOSEN) * settle;
    const phase = flight.phase + flight.beat * t;
    const swing = Math.sin(phase) * loose;
    const touched = elapsed - t;
    const rock = 0.3 * Math.exp(-5 * touched) * Math.sin(12 * touched);

    return {
      x: mix(from[0], hang[0], spent(t, ACROSS)) + sway * swing,
      y:
        mix(from[1], hang[1], spent(t, DOWN)) +
        fall * fallen(t) +
        sway * 0.3 * Math.cos(2 * phase) * loose,
      turn: rotation(
        rock - lean * swing,
        pitch + 0.28 * Math.cos(phase) * loose,
        heading + spin * t + TAU * Math.exp(-t / 0.6) * settle,
        TAU * rolls * Math.exp(-t / 0.5) * settle,
      ),
      alpha: alpha * smooth((until - time) / fade),
    };
  };
}

/** Has the wind let go of something right where it will then touch down at a point. */
export function landAt<T extends Pick<Flight, "from" | "fall"> & { readonly landing: number }>(
  [x, y]: Point,
  flight: T,
): T & Pick<Flight, "hang"> {
  const { from, fall, landing } = flight;
  const reach = (start: number, end: number, seconds: number) =>
    start + (end - start) / spent(landing, seconds);
  return {
    ...flight,
    hang: [reach(from[0], x, ACROSS), reach(from[1], y - fall * fallen(landing), DOWN)],
  };
}

/** What has landed, brushed off the line: it hops away from the pointer and falls on. */
export function hop(flight: Flight, direction: 1 | -1, fall: number): Flight {
  const { x, y } = fly(flight)(GUST_SECONDS)!;
  return {
    ...flight,
    delay: 0,
    from: [x, y],
    hang: [x + direction * 130, y - 46],
    fall,
    phase: direction > 0 ? 0 : Math.PI,
    rolls: direction,
    landing: undefined,
    until: undefined,
  };
}

/** Roll and turn about the piece itself, pitch it away from the viewer, then tilt it on screen. */
function rotation(tilt: number, pitch: number, heading: number, roll: number): Axis[] {
  const [st, ct, sp, cp] = [Math.sin(tilt), Math.cos(tilt), Math.sin(pitch), Math.cos(pitch)];
  const [sh, ch, sr, cr] = [Math.sin(heading), Math.cos(heading), Math.sin(roll), Math.cos(roll)];
  const place = (x: number, y: number, z: number): Axis => {
    const down = y * cp - z * sp;
    return [x * ct - down * st, x * st + down * ct, y * sp + z * cp];
  };
  return [place(ch * cr, sh * cr, -sr), place(-sh, ch, 0), place(ch * sr, sh * sr, cr)];
}
