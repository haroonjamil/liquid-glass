#version 300 es
// Every shape of one glass surface, in one pass.
//
// Coordinates: "local" is the surface's own untransformed CSS px (0, 0 at the border box's top
// left, y down), where shapes live. The backdrop is a viewport-sized texture in screen CSS px;
// local maps to screen by the surface's current transform (a scale and an offset).
//
// Shapes come in three groups, in this order in the arrays:
//   body   [0, uBodyEnd)          glass melted together with smooth-min: bodies and buttons
//   lenses [uBodyEnd, uLensEnd)   glass above the bodies that refracts them (tab lens, thumbs)
//   pills  [uLensEnd, uPillEnd)   flat ink laid on the body under its labels (selection pill)
//
// Output is premultiplied. Inside glass it is opaque; outside, shadows and the outline are
// black with the alpha that darkens whatever is behind by the right amount, so the canvas can
// sit over the live page.
precision highp float;
precision highp int;

out vec4 outColor;

uniform vec4 uFragToLocal;
uniform vec4 uLocalToScreen;
uniform vec2 uViewport;
// local CSS px per output pixel, the width of the anti-aliasing ramp
uniform float uPixel;

uniform sampler2D uBackdrop;
uniform sampler2D uFrost;
uniform int uFrosted;
uniform vec2 uFrostScale;
uniform float uFrostGamma;

uniform sampler2D uLabels;
uniform int uLabeled;
uniform vec4 uLabelMap;

const int MAX_SHAPES = 8;
uniform int uBodyEnd;
uniform int uLensEnd;
uniform int uPillEnd;
// center, half size
uniform vec4 uBox[MAX_SHAPES];
// clockwise from the top left
uniform vec4 uRadii[MAX_SHAPES];
// lift, magnify, alpha, merge radius with the shapes before it in its group
uniform vec4 uShape[MAX_SHAPES];
// straight RGBA, alpha 0 for none
uniform vec4 uShapeTint[MAX_SHAPES];
uniform float uShapeLight[MAX_SHAPES];
// 0 for circular corners, 1 for continuous ones
uniform float uSmoothing[MAX_SHAPES];

uniform float uDark;
// The rim's bend: depth it runs (CSS px), inward pull at the edge as a share of the corner
// radius, the falloff's power, and the red/blue split.
uniform float uBezel;
uniform float uPull;
uniform float uFalloff;
uniform float uDispersion;
// The face's tone on luma: lift, gain, curve, saturation
uniform vec4 uFace;
// Lighting: specular rims, sheen, hairline on the flanks, hairline kept at top and bottom
uniform vec4 uLighting;
// Frosted glass's sharp share: in the middle, and added towards the rim
uniform vec2 uSharp;
// The light: its axis on screen (y down) and the strength of specular glass's highlight (0: none)
uniform vec2 uLight;
uniform vec4 uTint;
// The dimming layer between the backdrop and the glass, 0..1 (clear glass over bright content)
uniform float uDim;
// x, y, sigma, spread
uniform vec4 uShadow;
uniform float uShadowAlpha;
uniform float uOpacity;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

struct Field {
  float d;
  vec2 n;
  vec2 c;
  vec2 h;
  // the corner radius where the point is
  float r;
  float alpha;
  float lift;
  float magnify;
  float light;
  vec4 tint;
};

// Continuous corners: a squircle at smoothing 0.8125. A corner of radius r keeps a circular arc around its middle
// and eases into each edge over a transition that reaches (1 + s) r from the corner along that
// edge. A side that is too short for its full reach gives up smoothing on that side only, so a
// capsule's ends stay a half circle while its long sides still ease in (its shoulders).
//
// The curve is drawn in polar form around the arc's centre C (r in from both edges): rho = r on
// the arc, and over a transition a cubic Hermite from the arc to the edge's tangent line, plus
// two terms fitted to the Bezier transition (within 0.03% of r for any smoothing up to 0.8125).
const float SQUIRCLE = 0.8125;
const float HALF_PI = 1.5707963;

// A transition of smoothing s, at polar angle psi from the edge's own axis: rho / r and its
// derivative with psi. psi runs from the arc's end (pi/2 - pi/4 s) to the edge (pi/2 + atan s).
vec2 transition(float s, float psi) {
  float pa = HALF_PI - 0.7853982 * s;
  if (s < 1e-3 || psi <= pa) return vec2(1.0, 0.0);
  float span = HALF_PI + atan(s) - pa;
  float u = clamp((psi - pa) / span, 0.0, 1.0);
  float root = sqrt(1.0 + s * s);
  float m1 = s * root * span;
  float s2 = s * s;
  float k1 = s2 * (-0.76417 + s * (0.00658 + s * (1.63745 - 0.77474 * s)));
  float k2 = s2 * (0.29963 + s * (-0.15395 + s * (0.60184 + 0.57503 * s)));
  float u2 = u * u;
  float v = 1.0 - u;
  float hermite = (2.0 * u2 * u - 3.0 * u2 + 1.0) + (3.0 * u2 - 2.0 * u2 * u) * root + (u2 * u - u2) * m1;
  float dHermite = (6.0 * u2 - 6.0 * u) + (6.0 * u - 6.0 * u2) * root + (3.0 * u2 - 2.0 * u) * m1;
  float bump = u2 * v * v;
  float dBump = 2.0 * u * v * v - 2.0 * u2 * v;
  float value = hermite + k1 * bump + k2 * bump * u;
  float slope = dHermite + k1 * dBump + k2 * (dBump * u + bump);
  return vec2(value, slope / span);
}

// Where a point lies against shape i: in the frame of the corner that owns it (q: the point
// measured from that corner's arc centre, r in from both edges), with the corner's smoothing
// along each of its edges.
struct Corner {
  vec2 q;
  vec2 side;
  float r;
  float sTop;
  float sSide;
  float edge;
  float span;
  // Field.r: the radius of the corner on the point's side of the centre
  float quadrant;
};

Corner cornerOf(int i, vec2 p) {
  vec4 box = uBox[i];
  vec2 rel = p - box.xy;
  vec2 h = box.zw;
  vec4 radii = uRadii[i];
  bool top, left;
  float r, shareX, shareY;
  // Equal nonzero radii split both axes at the center. Keep the existing handling
  // of degenerate corners where the denominators below are clamped.
  bool even = radii.x >= 1e-3 && all(equal(radii, radii.xxxx));
  if (even) {
    top = rel.y < 0.0;
    left = rel.x < 0.0;
    r = radii.x;
    shareX = h.x;
    shareY = h.y;
  } else {
    // Each corner owns the part of the shape nearest it. A side is split between its two corners
    // in proportion to their radii, so a large corner beside a small one (a menu's first row,
    // concentric with the menu above a small corner below) keeps its whole curve, and the two
    // curves meet on the straight part of the side between them.
    float splitLeft = h.y * (2.0 * radii.x / max(radii.x + radii.w, 1e-3) - 1.0);
    float splitRight = h.y * (2.0 * radii.y / max(radii.y + radii.z, 1e-3) - 1.0);
    top = rel.y < (rel.x < 0.0 ? splitLeft : splitRight);
    float splitTop = h.x * (2.0 * radii.x / max(radii.x + radii.y, 1e-3) - 1.0);
    float splitBottom = h.x * (2.0 * radii.w / max(radii.w + radii.z, 1e-3) - 1.0);
    left = rel.x < (top ? splitTop : splitBottom);
    r = left ? (top ? radii.x : radii.w) : (top ? radii.y : radii.z);
    // No corner reaches past its share of either side.
    shareY = left ? (top ? splitLeft + h.y : h.y - splitLeft) : (top ? splitRight + h.y : h.y - splitRight);
    shareX = top ? (left ? splitTop + h.x : h.x - splitTop) : (left ? splitBottom + h.x : h.x - splitBottom);
  }
  Corner c;
  c.r = min(r, min(shareX, shareY));
  // Equal radii and centre splits make this the same min as below.
  c.quadrant = even ? c.r : min(rel.x < 0.0 ? (rel.y < 0.0 ? radii.x : radii.w) : (rel.y < 0.0 ? radii.y : radii.z), min(h.x, h.y));
  float most = SQUIRCLE * clamp(uSmoothing[i], 0.0, 1.0);
  // Smoothing along the horizontal edge (it eases into the top or bottom) and the vertical one.
  c.sTop = c.r > 1e-3 ? clamp(shareX / c.r - 1.0, 0.0, most) : 0.0;
  c.sSide = c.r > 1e-3 ? clamp(shareY / c.r - 1.0, 0.0, most) : 0.0;
  // Measured from the owning corner, not mirrored about the middle: a corner's region can
  // reach past the middle when it is the larger of the two on its side.
  c.side = vec2(left ? -1.0 : 1.0, top ? -1.0 : 1.0);
  c.q = rel * c.side - (h - c.r);
  c.edge = max(c.q.x, c.q.y) - c.r;
  c.span = length(c.q);
  return c;
}

// The corner lies between the rays (1, -sSide) and (-sTop, 1).
bool inCurve(Corner c) {
  return c.r > 1e-3 && c.span > 1e-4 && c.q.y >= -c.sSide * c.q.x && c.q.x >= -c.sTop * c.q.y;
}

// Circular on both sides, the curve is the arc itself: rho = r, no slope.
bool circular(Corner c) {
  return c.sTop < 1e-3 && c.sSide < 1e-3;
}

// The curve in polar form around the arc's centre, at the point: rho and its slope relative to rho.
vec2 curveAt(Corner c) {
  float phi = atan(c.q.y, c.q.x);
  // The top's transition is measured from the x axis, the side's (mirrored) from the y axis.
  bool useTop = phi > 0.7853982;
  vec2 shape = transition(useTop ? c.sTop : c.sSide, useTop ? phi : HALF_PI - phi);
  return vec2(c.r * shape.x, (useTop ? shape.y : -shape.y) / shape.x);
}

// Signed distance to shape i, the outward normal of its nearest edge, and the corner radius on
// the point's side (Field.r). Exact along the straight edges; in a corner, the distance to the
// curve along its normal, to first order, and never deeper than the nearest edge's line.
float shapeDistance(int i, vec2 p, out vec2 normal, out float radius) {
  Corner c = cornerOf(i, p);
  radius = c.quadrant;
  if (inCurve(c)) {
    vec2 u = c.q / c.span;
    if (circular(c)) {
      normal = u * c.side;
      return max(c.span - c.r, c.edge);
    }
    vec2 curve = curveAt(c);
    float stretch = sqrt(1.0 + curve.y * curve.y);
    normal = (u - curve.y * vec2(-u.y, u.x)) / stretch * c.side;
    return max((c.span - curve.x) / stretch, c.edge);
  }
  if (max(c.q.x, c.q.y) > 0.0) {
    // Beside one straight edge.
    normal = (c.q.x > c.q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * c.side;
  } else {
    // Along the straight edges, lean towards every edge that is nearly as close, so the bend
    // turns smoothly around tight corners instead of folding along the diagonal.
    vec2 w = exp((c.q - max(c.q.x, c.q.y)) / max(uBezel * 0.35, 1.0));
    normal = normalize(w * c.side);
  }
  return c.edge;
}

// The same distance as shapeDistance, without the normal.
float shapeDistanceOnly(int i, vec2 p) {
  Corner c = cornerOf(i, p);
  if (!inCurve(c)) return c.edge;
  if (circular(c)) return max(c.span - c.r, c.edge);
  vec2 curve = curveAt(c);
  return max((c.span - curve.x) / sqrt(1.0 + curve.y * curve.y), c.edge);
}

Field shapeField(int i, vec2 p) {
  Field f;
  f.d = shapeDistance(i, p, f.n, f.r);
  f.c = uBox[i].xy;
  f.h = uBox[i].zw;
  f.lift = uShape[i].x;
  f.magnify = uShape[i].y;
  f.alpha = uShape[i].z;
  f.light = uShapeLight[i];
  f.tint = uShapeTint[i];
  return f;
}

// Polynomial smooth-min. Every attribute blends with the same share, so the refraction of
// the melted shape stays continuous where two shapes meet.
float shareOf(float a, float b, float k) {
  return k > 1e-3 ? clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0) : (a <= b ? 1.0 : 0.0);
}

// A group is never empty (to > from), so it starts from its first shape: a lone body, nearly
// every surface, runs no loop at all.
Field groupField(int from, int to, vec2 p) {
  Field a = shapeField(from, p);
  for (int i = from + 1; i < to; i += 1) {
    Field b = shapeField(i, p);
    float k = uShape[i].w;
    float s = shareOf(a.d, b.d, k);
    a.d = mix(b.d, a.d, s) - k * s * (1.0 - s);
    a.n = mix(b.n, a.n, s);
    a.c = mix(b.c, a.c, s);
    a.h = mix(b.h, a.h, s);
    a.r = mix(b.r, a.r, s);
    a.alpha = mix(b.alpha, a.alpha, s);
    a.lift = mix(b.lift, a.lift, s);
    a.magnify = mix(b.magnify, a.magnify, s);
    a.light = mix(b.light, a.light, s);
    a.tint = mix(b.tint, a.tint, s);
  }
  float length2 = dot(a.n, a.n);
  a.n = length2 > 1e-8 ? a.n * inversesqrt(length2) : vec2(0.0, -1.0);
  return a;
}

float groupDistance(int from, int to, vec2 p) {
  float a = shapeDistanceOnly(from, p);
  for (int i = from + 1; i < to; i += 1) {
    float b = shapeDistanceOnly(i, p);
    float k = uShape[i].w;
    float s = shareOf(a, b, k);
    a = mix(b, a, s) - k * s * (1.0 - s);
  }
  return a;
}

float gaussianEdge(float x) {
  float a = abs(x) * 0.70710678;
  float t = 1.0 + a * (0.278393 + a * (0.230389 + a * (0.000972 + a * 0.078108)));
  float e = 1.0 - 1.0 / (t * t * t * t);
  return 0.5 * (1.0 + sign(x) * e);
}

float coverage(float d) {
  // A soft pixel footprint in local units, including at fractional display scales.
  return 1.0 - smoothstep(-0.8 * uPixel, 0.8 * uPixel, d);
}

// Coverage of a thin stroke that fades from the boundary toward positive d. Average
// three nested strokes to approximate a smoothstep falloff across its width. Subtract
// the same silhouette each time so the stroke never overlaps the opposite side.
float rimCoverage(float d, float width) {
  if (d <= -0.8 * uPixel || d >= width + 0.8 * uPixel) return 0.0;
  float inner = coverage(d - width * 0.173);
  float middle = coverage(d - width * 0.5);
  float outer = coverage(d - width * 0.827);
  return max((7.0 * (inner + outer) + 16.0 * middle) / 30.0 - coverage(d), 0.0);
}

vec2 toScreen(vec2 local) {
  return local * uLocalToScreen.xy + uLocalToScreen.zw;
}

vec3 sharpAt(vec2 local) {
  return texture(uBackdrop, toScreen(local) / uViewport).rgb;
}

vec3 behindAt(vec2 local) {
  if (uFrosted == 1) return pow(texture(uFrost, toScreen(local) * uFrostScale).rgb, vec3(1.0 / uFrostGamma));
  return sharpAt(local);
}

// The face's tone: a milky lift of the darks and a gain on luma, then saturation around the
// toned luma. Clear glass is the identity.
vec3 face(vec3 seen) {
  if (uFace.x == 0.0) return seen; // Clear glass.
  float l = dot(seen, LUMA);
  float tl = uFace.x + l * (uFace.y - uFace.z * l);
  // Recover subtle colors lost to frost, easing off on vivid pixels before channels clip.
  float chroma = max(max(seen.r, seen.g), seen.b) - min(min(seen.r, seen.g), seen.b);
  float saturation = uFace.w * (1.0 - 0.38 * smoothstep(0.12, 0.72, chroma));
  return clamp(vec3(tl) + (seen - vec3(l)) * saturation, 0.0, 1.0);
}

// Colored glass keeps some of the light and dark of what is behind it.
vec3 tinted(vec3 seen, vec4 tint) {
  float l = dot(seen, LUMA);
  return mix(seen, clamp(tint.rgb * (0.75 + 0.5 * l), 0.0, 1.0), tint.a);
}

// The light comes from straight above (y is down); specular glass turns the same highlights to
// `uLight`, so they slide around the rim toward the pointer and stay exactly as subtle.
const vec2 LIGHT_AXIS = vec2(0.0, -1.0);
const float BEVEL = 1.2;
const float SHADE_DEPTH = 18.0;
const float SHEEN_DEPTH = 6.0;
const float SHADE = 0.019;
const float HAIRLINE_WIDTH = 0.85;

// The lighting on the face: a faint shade inside the lit edge and along the flanks, a sheen
// screen-blended just inside the top and bottom, and two thin specular rims on the bevel.
vec3 finish(vec3 seen, vec2 n, float d) {
  if (d <= -SHADE_DEPTH) return seen;
  float within = max(-d, 0.0);
  float facing = dot(n, uLight.xy);
  float alignment = abs(facing);
  // Only one of the opposing lights contributes at a time.
  float shine = alignment * alignment * alignment;
  float flank = 1.0 - alignment;
  float bump = smoothstep(0.0, 7.0, within) * (1.0 - smoothstep(7.0, SHADE_DEPTH, within));
  float flankBand = 1.0 - smoothstep(5.0, 17.0, within);
  seen *= 1.0 - (SHADE * max(facing, 0.0) * bump + SHADE * flank * flankBand);
  // The caller multiplies by face coverage. Keep the highlight's weight relative to
  // the covered part of the pixel. 0.85 gives the same area as the old cos^3 bevel.
  float bevel = rimCoverage(-d, 0.85 * BEVEL) / max(coverage(d), 1e-4);
  float gleam = uLighting.x * shine * bevel;
  float carried = 1.0 - clamp(within / SHEEN_DEPTH, 0.0, 1.0);
  float sheen = uLighting.y * shine * carried;
  seen += (1.0 - seen) * sheen;
  return min(seen + gleam, vec3(1.0));
}

// Darken only the part of the pixel occupied by the outer hairline. Bound the opacity
// before weighting it, so shades near black cannot turn a sliver into a solid dot.
float hairline(vec2 p, vec2 n, float d) {
  float band = rimCoverage(d, HAIRLINE_WIDTH);
  if (band <= 0.0) return 0.0;
  float flank = 1.0 - abs(dot(n, LIGHT_AXIS));
  float strength = uLighting.z * mix(uLighting.w, 1.0, flank);
  float luma = dot(sharpAt(p), LUMA);
  return band * min(strength / max(luma, 0.35), 0.9);
}

// How far the rim pulls a point inward, at `within` px inside an edge of corner radius `radius`.
float rimPull(float within, float radius) {
  float band = clamp(uBezel, 1.0, radius);
  float depth = clamp(within / band, 0.0, 1.0);
  // Past the band the pull is pow(0, falloff) = 0 (falloff >= 0.5): the whole interior.
  if (depth >= 1.0) return 0.0;
  return radius * uPull * pow(1.0 - depth, uFalloff);
}

vec3 bodyColor(vec2 p, Field f) {
  float within = max(-f.d, 0.0);
  float radius = max(min(f.r, min(f.h.x, f.h.y)), 1.0);
  float pull = rimPull(within, radius);
  float spread = uDispersion * pull / max(radius * uPull, 1e-3);
  vec2 shift = -f.n * pull;
  vec2 at = f.c + (p - f.c) / max(f.magnify, 1e-3);
  vec3 seen;
  if (spread > 1e-3) {
    seen = vec3(
      behindAt(at + shift * (1.0 - spread)).r,
      behindAt(at + shift).g,
      behindAt(at + shift * (1.0 + spread)).b
    );
  } else {
    seen = behindAt(at + shift);
  }
  if (uFrosted == 1) {
    // Part of the sharp backdrop shows through the frost, most at the rim, so the bend reads.
    float rim = pull / max(radius * uPull, 1e-3);
    float share = clamp(uSharp.x + uSharp.y * rim, 0.0, 1.0);
    if (share > 1e-3) {
      vec3 sharp = spread > 1e-3
        ? vec3(sharpAt(at + shift * (1.0 - spread)).r, sharpAt(at + shift).g, sharpAt(at + shift * (1.0 + spread)).b)
        : sharpAt(at + shift);
      seen = mix(seen, sharp, share);
    }
  }
  seen = face(seen * (1.0 - uDim));
  if (uTint.a > 0.0) seen = tinted(seen, uTint);
  if (f.tint.a > 0.0) seen = tinted(seen, f.tint);
  seen += (1.0 - seen) * f.light * (uDark > 0.5 ? 0.18 : 0.3);
  return finish(seen, f.n, f.d);
}

#ifdef GLASS_EXTENDED
vec4 pillsAt(vec2 p) {
  vec4 sum = vec4(0.0);
  for (int i = uLensEnd; i < uPillEnd; i += 1) {
    float c = coverage(shapeDistanceOnly(i, p)) * uShape[i].z;
    if (c <= 0.0) continue;
    vec4 tint = uShapeTint[i].a > 0.0 ? uShapeTint[i] : (uDark > 0.5 ? vec4(1.0, 1.0, 1.0, 0.12) : vec4(0.0, 0.0, 0.0, 0.075));
    // On light glass the pill is a touch lighter at the top, like a lit groove.
    float lift = uDark > 0.5 ? 1.0 : 1.0 + 0.17 * clamp(-(p.y - uBox[i].y) / max(uBox[i].w, 1.0), -1.0, 1.0);
    vec4 ink = vec4(clamp(tint.rgb * lift, 0.0, 1.0) * tint.a, tint.a) * c;
    sum = ink + sum * (1.0 - ink.a);
  }
  return sum;
}
#endif

vec4 groundAt(vec2 p) {
  if (uBodyEnd <= 0) return vec4(0.0);
  Field f;
  float cover = 0.0;
  float dark = 0.0;
  // A lone body's distance is never less than how far the point is outside its box. Past the
  // hairline's reach by more than a pixel, face and hairline are exactly 0: only the shadow
  // remains (the bleed, much of the canvas).
  vec2 outBox = abs(p - uBox[0].xy) - uBox[0].zw;
  if (uBodyEnd == 1 && max(outBox.x, outBox.y) > HAIRLINE_WIDTH + 2.0 * uPixel + 0.0625) {
    f.alpha = uShape[0].z;
  } else {
    f = groupField(0, uBodyEnd, p);
    cover = coverage(f.d) * f.alpha;
    dark = hairline(p, f.n, f.d) * f.alpha;
  }
  if (uShadowAlpha > 0.0 && cover < 1.0) {
    float castDistance = groupDistance(0, uBodyEnd, p - uShadow.xy) - uShadow.w;
    float shade = uShadow.z > 0.0 ? 1.0 - gaussianEdge(castDistance / uShadow.z) : coverage(castDistance);
    // The shadow fills the remaining area outside both the face and the hairline.
    dark += (1.0 - cover - dark) * uShadowAlpha * shade * f.alpha;
  }
  vec4 outside = vec4(0.0, 0.0, 0.0, dark);
  if (cover <= 0.0) return outside;
  vec3 body = bodyColor(p, f);
#ifdef GLASS_EXTENDED
  vec4 pill = pillsAt(p);
  body = pill.rgb + body * (1.0 - pill.a);
#endif
  if (uLabeled == 1) {
    vec4 label = texture(uLabels, p * uLabelMap.xy + uLabelMap.zw);
    body = label.rgb + body * (1.0 - label.a);
  }
  return vec4(body * cover, cover) + outside;
}

#ifdef GLASS_EXTENDED
// What a lens sees at a point: the bodies composited over the sharp backdrop.
vec3 groundOpaque(vec2 p) {
  vec4 ground = groundAt(p);
  return ground.rgb + sharpAt(p) * (1.0 - ground.a);
}

vec4 lensAt(vec2 p, vec4 under) {
  Field f = groupField(uBodyEnd, uLensEnd, p);
  float cover = coverage(f.d) * f.alpha;
  float halfMin = max(min(f.h.x, f.h.y), 1.0);
  // Lens numbers are tuned for a lens about 84 px tall and scale with it.
  float fit = clamp(halfMin / 42.0, 0.25, 1.5);
  float lift = clamp(f.lift, 0.0, 1.0);

  // A lifted lens casts a soft ring of shadow just past its edge. At rest (no lift) or fully
  // covered, the ring's weight is 0.
  float shade = 0.0;
  if (lift > 0.0 && cover < 1.0) {
    float sigma = 9.0 * fit;
    float drop = groupDistance(uBodyEnd, uLensEnd, p - vec2(0.0, 6.0 * fit));
    float ring = gaussianEdge((drop + min(36.0 * fit, halfMin * 0.9)) / sigma) - gaussianEdge(drop / sigma);
    shade = clamp(0.06 * lift * f.alpha * ring * (1.0 - cover), 0.0, 1.0);
  }
  vec4 result = vec4(under.rgb * (1.0 - shade), under.a + shade * (1.0 - under.a));
  if (cover <= 0.0) return result;

  float within = max(-f.d, 0.0);
  // At rest a thumb bends like the body; lifted it bends like a lens, hard and only at the
  // very rim, with color fringes there.
  float bodyPull = rimPull(within, max(min(f.r, halfMin), 1.0));
  vec2 bodyShift = -f.n * bodyPull;
  // The lens: its middle shows what is
  // under it unbent; only its outer tenth bends, by 0.155 of its height at the very rim, along a
  // quarter circle, with red and blue parting from green by up to 0.053 of its height there.
  float size = 2.0 * halfMin;
  float lensBand = max(0.1 * size, 1.0);
  float t = clamp(within / lensBand, 0.0, 1.0);
  float lensCurve = 1.0 - sqrt(max(t * (2.0 - t), 0.0));
  vec2 lensShift = -f.n * 0.155 * size * lensCurve;
  vec2 shift = mix(bodyShift, lensShift, lift);
  // Fringes only right at the rim, where the bend is steepest.
  float split = mix(uDispersion * bodyPull, 0.03 * size * lensCurve * lensCurve, lift);
  vec2 at = f.c + (p - f.c) / max(f.magnify, 1e-3) + shift;
  vec3 seen = vec3(0.0);
  int taps = split > 0.01 ? 3 : 1;
  for (int ch = 0; ch < 3; ch += 1) {
    if (ch >= taps) break;
    float off = taps == 3 ? float(ch - 1) * split : 0.0;
    vec3 g = groundOpaque(at + f.n * off);
    if (taps == 1) seen = g;
    else if (ch == 0) seen.r = g.r;
    else if (ch == 1) seen.g = g.g;
    else seen.b = g.b;
  }
  // A thumb's tint is its paint (a white knob at rest), so it covers rather than colors.
  if (f.tint.a > 0.0) seen = mix(seen, f.tint.rgb, f.tint.a);
  seen += (1.0 - seen) * f.light * (uDark > 0.5 ? 0.18 : 0.3);
  seen = finish(seen, f.n, f.d);
  float rim = rimCoverage(-f.d, uPixel * 0.9) / max(coverage(f.d), 1e-4);
  float line = rim * 0.45 * (uDark > 0.5 ? 0.4 : 1.6) * smoothstep(0.0, 0.35, lift);
  vec3 edge = uDark > 0.5 ? vec3(0.75, 0.75, 0.78) : vec3(0.7, 0.7, 0.72);
  seen = mix(seen, edge, clamp(line, 0.0, 1.0));
  return vec4(seen * cover, cover) + result * (1.0 - cover);
}
#endif

void main() {
  vec2 p = gl_FragCoord.xy * uFragToLocal.xy + uFragToLocal.zw;
  vec4 color = groundAt(p);
#ifdef GLASS_EXTENDED
  if (uLensEnd > uBodyEnd) color = lensAt(p, color);
#endif
  outColor = color * uOpacity;
}
