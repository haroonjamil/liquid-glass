import type { Look, Point } from "./season";

export const MAPLE = 0;
export const BEECH = 1;

// Coverage in red, veins in green.
function draw(ctx: CanvasRenderingContext2D) {
  const line = (width: number, color: string, start: Point, bend: Point, end: Point) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(...start);
    ctx.quadraticCurveTo(...bend, ...end);
    ctx.stroke();
  };
  ctx.lineCap = "round";
  ctx.fillStyle = "#f00";

  // Japanese maple: seven slender lobes around the top of the stem.
  const lobes = [0, 0.62, -0.62, 1.24, -1.24, 1.95, -1.95].map((angle) => {
    const spread = Math.abs(angle);
    return {
      angle,
      length: 1.02 - 0.16 * spread - 0.07 * spread ** 2,
      width: 0.2 - 0.045 * spread,
    };
  });
  ctx.save();
  ctx.translate(MAPLE + 0.5, 0.43);
  ctx.scale(0.34, 0.34);
  for (const { angle, length, width } of lobes) {
    ctx.save();
    ctx.rotate(-angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(width * 1.15, length * 0.22, width * 0.95, length * 0.55, 0, length);
    ctx.bezierCurveTo(-width * 0.95, length * 0.55, -width * 1.15, length * 0.22, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  line(0.045, "#f00", [0, 0], [0.03, -0.35], [0.12, -0.72]);
  ctx.globalCompositeOperation = "lighter";
  for (const { angle, length } of lobes) {
    const [x, y] = [Math.sin(angle) * length * 0.9, Math.cos(angle) * length * 0.9];
    line(0.022, "#0f0", [0, 0], [x / 2, y / 2], [x, y]);
  }
  ctx.restore();

  // Beech: a pointed oval with ribs to its edge.
  ctx.save();
  ctx.translate(BEECH + 0.5, 0.33);
  ctx.scale(0.5, 0.5);
  for (const side of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(0, -0.02);
    ctx.bezierCurveTo(side * 0.3, 0.04, side * 0.5, 0.34, side * 0.36, 0.64);
    ctx.bezierCurveTo(side * 0.27, 0.84, side * 0.1, 0.9, 0, 1.06);
    ctx.fill();
  }
  line(0.03, "#f00", [0, 0], [0.02, -0.18], [0.07, -0.34]);
  ctx.globalCompositeOperation = "lighter";
  line(0.022, "#0f0", [0, 0], [0, 0.5], [0, 1]);
  for (let y = 0.08; y < 0.8; y += 0.13) {
    for (const side of [0.2, -0.2])
      line(0.011, "#0f0", [0, y], [side, y + 0.08], [side * 1.8, y + 0.24]);
  }
  ctx.restore();
}

export const leaves: Look = {
  draw,
  shapes: 2,
  bend: `
// A leaf that has started to dry: curled along its length, a little wavy, and creased at the
// midrib, softly if it's out of focus.
vec3 bend(vec2 p) {
  float a = 0.8 * p.y;
  float lift = 0.34 * sqrt(p.x * p.x + 0.006 + blur) - 0.08 * p.x * p.x + 0.05 * p.x * sin(7.0 * p.y + 3.0 * p.x);
  return vec3(p.x, sin(a) / 0.8 - lift * sin(a), (1.0 - cos(a)) / 0.8 + lift * cos(a));
}`,
  paint: `
// Coverage and veins. Out of focus leaves average a soft disc of the shape.
vec2 sampleLeaf() {
  if (blur == 0.0) return texture(shapes, uv).rg;
  vec2 sum = vec2(0);
  float total = 0.0;
  for (int i = 0; i < 32; i++) {
    float r = sqrt((float(i) + 0.5) / 32.0), a = float(i) * 2.39996, w = exp(-2.2 * r * r);
    sum += w * textureLod(shapes, uv + blur * r * vec2(0.5 * cos(a), sin(a)), log2(max(1.0, blur * 90.0))).rg;
    total += w;
  }
  return sum / total;
}

vec4 paint() {
  vec2 leaf = sampleLeaf();
  vec3 n = normalize(normal);
  bool under = n.z < 0.0;
  if (under) n = -n;
  float facing = dot(n, LIGHT);
  // Darker toward the edge unless it's a blur, lighter along the veins, paler underneath.
  float inside = max(textureLod(shapes, uv, 3.6).r, blur * 10.0);
  vec3 c = color * mix(0.62, 1.06, smoothstep(0.25, 0.95, inside));
  c += (c * 0.22 + 0.03) * leaf.g * 0.8;
  if (under) c = mix(c, vec3(1.2, 0.96, 0.7) * dot(c, vec3(0.4, 0.45, 0.15)), 0.3);
  // Turned away from the light, it comes through the leaf instead.
  vec3 lit = c * (0.42 + 0.78 * max(0.0, (facing + 0.25) / 1.25));
  lit += c * vec3(1.35, 0.95, 0.6) * max(0.0, -facing) * 0.85;
  lit += vec3(0.16, 0.14, 0.11) * pow(max(0.0, dot(n, normalize(LIGHT + vec3(0, 0, 1)))), 26.0);
  return vec4(lit, leaf.r);
}`,
};
