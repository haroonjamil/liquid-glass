import { TAU } from "./flight";
import type { Look } from "./season";

export const FERN = 0;
export const PLATE = 1;
export const STAR = 2;
export const POWDER = 3;
export const DRIFT = 4;

/** The outline of the drift, from its left foot at -1 to its right foot at 1. */
export const heap = (v: number) =>
  (1 - v * v) ** 2 * (0.79 + 0.18 * Math.sin(5.1 * v + 0.9) + 0.08 * Math.sin(12.2 * v + 2.2));
export const HALF = 52;
export const TALL = 9;

/** Three kinds of crystal, a clump of powder and the drift. */
function draw(ctx: CanvasRenderingContext2D) {
  // Coverage goes in red. Green is for the ridges etched into a crystal, and for the side of the
  // drift that's in the shade.
  let ink!: (value: number) => string;
  /** Draws a shape with a radius of one around the middle of its cell. */
  const cell = (shape: number, covers: () => void, details = () => {}) => {
    for (const part of [covers, details]) {
      ink = (value) => (part === covers ? `rgb(${value * 255} 0 0)` : `rgb(0 ${value * 255} 0)`);
      ctx.save();
      ctx.beginPath();
      ctx.rect(shape, 0, 1, 1);
      ctx.clip();
      ctx.translate(shape + 0.5, 0.5);
      ctx.scale(0.3, 0.3);
      ctx.strokeStyle = ctx.fillStyle = ink(1);
      part();
      ctx.restore();
    }
  };
  const path = (...points: number[]) => {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  };
  const line = (width: number, ...points: number[]) => {
    ctx.lineWidth = width;
    path(...points);
    ctx.stroke();
  };
  const fill = (...points: number[]) => {
    path(...points);
    ctx.fill();
  };
  const pour = (gradient: CanvasGradient, ...values: number[]) => {
    values.forEach((value, i) => gradient.addColorStop(i / (values.length - 1), ink(value)));
    ctx.fillStyle = gradient;
    ctx.fillRect(-2, -2, 4, 4);
  };
  /** A pair of side branches, at sixty degrees like everything else in ice. */
  const branches = (width: number, at: number, length: number) => {
    for (const side of [0.866, -0.866]) line(width, 0, -at, side * length, -at - length / 2);
  };
  const six = (arm: () => void) => {
    for (let i = 0; i < 6; i++) {
      ctx.rotate(TAU / 6);
      arm();
    }
  };
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.globalCompositeOperation = "lighter";

  cell(
    FERN,
    () =>
      six(() => {
        line(0.14, 0, 0, 0, -0.95);
        branches(0.125, 0.4, 0.27);
        branches(0.115, 0.68, 0.25);
        fill(0, 0, -0.12, -0.21, 0.12, -0.21);
      }),
    () => six(() => line(0.03, 0, -0.1, 0, -0.9)),
  );
  cell(
    PLATE,
    () =>
      six(() => {
        line(0.13, 0, 0, 0, -0.6);
        fill(0, -1.02, 0.19, -0.8, 0.19, -0.62, 0, -0.48, -0.19, -0.62, -0.19, -0.8);
        branches(0.085, 0.36, 0.17);
        fill(0, 0, -0.135, -0.234, 0.135, -0.234);
      }),
    () =>
      six(() => {
        line(0.025, 0, -0.05, 0, -0.93);
        line(0.02, 0.11, -0.75, 0, -0.62, -0.11, -0.75);
      }),
  );
  cell(
    STAR,
    () =>
      six(() => {
        fill(0, 0, 0.115, -0.4, 0.03, -1, -0.03, -1, -0.115, -0.4);
        branches(0.085, 0.56, 0.22);
        ctx.rotate(TAU / 12);
        fill(0, 0, 0.09, -0.2, 0.02, -0.44, -0.02, -0.44, -0.09, -0.2);
        ctx.rotate(-TAU / 12);
      }),
    () => six(() => line(0.025, 0, -0.08, 0, -0.9)),
  );

  // Soft balls of snow, run together. Lopsided, so it looks different whichever way it's turned.
  cell(POWDER, () => {
    ctx.globalCompositeOperation = "screen";
    const balls = [
      [-0.2, 0.1, 0.68],
      [0.36, -0.2, 0.5],
      [0.3, 0.42, 0.34],
    ] as const;
    for (const [x, y, r] of balls)
      pour(ctx.createRadialGradient(x, y, 0, x, y, r), 1, 1, 1, 0.85, 0.5, 0.15, 0);
  });

  // Its foot is the cell's lower edge, so the hairline cuts it off clean.
  const floor = 0.5 / 0.3;
  cell(
    DRIFT,
    () => {
      const outline = [];
      for (let v = -1; v <= 1; v += 0.02)
        outline.push(v * floor, floor * (1 - heap(v) * (TALL / HALF)));
      fill(...outline, floor, floor, -floor, floor);
    },
    () => {
      pour(
        ctx.createLinearGradient(-0.4 * floor, 0, 0.8 * floor, 0),
        0,
        0.03,
        0.2,
        0.6,
        0.62,
        0.45,
      );
      pour(ctx.createLinearGradient(0, 0.8 * floor, 0, floor), 0, 0.25);
    },
  );
}

export const snow: Look = {
  draw,
  shapes: DRIFT + 1,
  bend: `vec3 bend(vec2 p) { return vec3(p, 0); }`,
  paint: `
float cover(vec2 spot, float lod) { return textureLod(shapes, spot, lod).r; }

vec4 paint() {
  vec2 here = texture(shapes, uv).rg;
  if (shape >= ${POWDER}.0) {
    // The drift has its shade drawn in. Powder is darker away from the light however it's turned.
    vec2 light = normalize((vec3(LIGHT.xy, 0) * turn).xy), spot = vec2(uv.x * ${DRIFT + 1}.0 - shape, uv.y) - 0.5;
    float shade = shape == ${DRIFT}.0 ? here.g : clamp(0.32 - 1.8 * dot(spot, light), 0.0, 0.7);
    return vec4(mix(mix(color, vec3(1), 0.75), color * 0.94, shade), here.r);
  }

  // A crystal is cut in relief: the blur of its outline stands in for how thick it is.
  vec2 texel = 1.0 / vec2(textureSize(shapes, 0)), span = fwidth(uv) / texel;
  float lod = max(2.4, log2(max(span.x, span.y)) + 0.6);
  vec2 d = 0.7 * exp2(lod) * texel;
  vec2 slope = vec2(cover(uv + vec2(d.x, 0), lod) - cover(uv - vec2(d.x, 0), lod), cover(uv + vec2(0, d.y), lod) - cover(uv - vec2(0, d.y), lod));
  float facing = dot(turn * normalize(vec3(-1.6 * slope, sign(turn[2].z))), LIGHT);
  vec3 deep = color * 0.8;
  vec3 c = mix(deep, mix(color, vec3(1), 0.8), smoothstep(-1.1, 0.85, facing));
  c = mix(deep, c, mix(1.0, smoothstep(0.15, 0.75, cover(uv, lod)), 0.65));
  c = mix(c, vec3(1), 0.55 * here.g * smoothstep(0.2, 0.7, facing));
  return vec4(c, here.r);
}`,
};
