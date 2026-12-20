/** The text column and the window around it, in CSS pixels from the page's top left corner. */
export interface Stage {
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly right: number;
  /** The hairline under the header, where something comes to rest. */
  readonly rule: number;
}

export type Point = readonly [x: number, y: number];
export type Color = readonly [r: number, g: number, b: number];
export type Axis = readonly [x: number, y: number, z: number];

interface Pose {
  readonly x: number;
  readonly y: number;
  /** Where the piece's own axes point: across it, along it, out of its face. */
  readonly turn: readonly Axis[];
  readonly alpha: number;
}

/** One leaf, crystal or grain. */
export interface Piece {
  /** Which of its season's shapes. */
  readonly shape: number;
  readonly color: Color;
  /** From tip to tip. */
  readonly size: number;
  /** How far out of focus it is. */
  readonly blur?: number;
  /** Where it is, `time` seconds in, or null before it sets off. Depends on nothing else, so a
      dropped frame or a hidden tab never sends it off course. */
  readonly pose: (time: number) => Pose | null;
}

/** What a season's pieces are made of. */
export interface Look {
  /** Draws its `shapes` in cells one unit wide, side by side, each filling 60% of its cell.
      Coverage goes in red, and whatever else `paint` needs in green. */
  readonly draw: (ctx: CanvasRenderingContext2D) => void;
  readonly shapes: number;
  /** GLSL for `vec3 bend(vec2 p)`, the surface of a piece from -1 to 1. */
  readonly bend: string;
  /** GLSL for `vec4 paint()`, its color and coverage at `uv`. */
  readonly paint: string;
}

export interface Season {
  readonly look: Look;
  /** What the gust throws across the page. All of it is gone by GUST_SECONDS. */
  readonly thrown: (stage: Stage) => Piece[];
  /** What comes down on the hairline and stays. */
  readonly landed: (stage: Stage) => Piece[];
  /** The same, brushed off to one side. */
  readonly brushed: (stage: Stage, direction: 1 | -1) => Piece[];
  /** Room for what stays, and a little around it to be touched. */
  readonly room: { readonly width: number; readonly height: number };
}

/** Under the five seconds after which moving things have to come with a way to stop them. */
export const GUST_SECONDS = 4.8;
