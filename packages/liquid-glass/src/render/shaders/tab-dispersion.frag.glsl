#version 300 es
precision highp float;

// The input is the premultiplied bar seen through a lifted tab or segment.
// Only the transmitted image disperses. Reflections sit on the glass surface.
uniform sampler2D uBar;
uniform sampler2D uBackdrop;
uniform vec4 uFragToLocal;
uniform vec4 uLocalToBackdrop;
uniform vec2 uOrigin;
uniform vec4 uBox; // centre, half extents in local points
uniform vec4 uRadii;
uniform vec4 uSplits;
uniform float uSmoothing;
uniform vec4 uLensLight; // light axis, shine, sheen
uniform float uLift;
uniform float uOpacity;
uniform float uPixel;
out vec4 outColor;

#include "corners.glsl"

const float LIP_OUTER = 0.47;
const float LIP_INNER = 0.11;

vec3 readLayer(vec2 uv, vec2 background) {
  vec4 glass = textureLod(uBar, uv, 0.0);
  // A ray leaving the bar lands on the page, including any text outside it.
  if (glass.a < 1.0) glass.rgb += (1.0 - glass.a) * textureLod(uBackdrop, background, 0.0).rgb;
  return glass.rgb;
}

void main() {
  vec2 texel = gl_FragCoord.xy - uOrigin;
  vec4 base = texelFetch(uBar, ivec2(texel), 0);
  vec2 p = gl_FragCoord.xy * uFragToLocal.xy + uFragToLocal.zw;
  // Follow the same continuous shoulders as the refracted selection, even mid-stretch.
  float radius = min(uBox.z, uBox.w);
  Corner lens = cornerOf(p, uBox, uRadii, uSplits, uSmoothing);
  vec2 n = vec2(0.0);
  float depth = -lens.edge;
  // Most of the bar is outside the lens even before rounding its corners.
  if (depth > -LIP_OUTER - uPixel) depth = -cornerDistance(lens, 0.0, n);
  float band = radius * 0.4;
  if (depth > 0.0 && depth < band) {
    // Over the rounded shoulder the spectrum follows the horizontal edge
    // farther around the curve. Keep the full sample span as the axis turns.
    float shoulder = smoothstep(0.0, 0.65, abs(n.y));
    vec2 direction = normalize(vec2(n.x * (1.0 - 0.6 * shoulder), n.y));
    // Rotate the sampling axis 15 degrees before exchanging x and y.
    // Across the top the red image trails to the right, along the left
    // side it trails down. The order reverses at the opposite edge.
    vec2 axis = mat2(-0.258819, 0.965926, 0.965926, 0.258819) * direction;
    // At full lift the outer samples reach 1/19 of the lens diameter.
    vec2 stepLocal = axis * (2.0 * radius * uLift / (19.0 * 3.0));
    vec2 invSize = 1.0 / vec2(textureSize(uBar, 0));
    vec2 uv = texel * invSize;
    vec2 stepUV = stepLocal * invSize / uFragToLocal.xy;
    vec2 bg = p * uLocalToBackdrop.xy + uLocalToBackdrop.zw;
    vec2 stepBG = stepLocal * uLocalToBackdrop.xy;

    // Seven equally spaced images with triangular spectral responses.
    // Reuse the centre read. Both sides contribute to green.
    vec3 sum = vec3(0.0, base.g * 3.0, 0.0);
    for (int i = 1; i <= 3; ++i) {
      float k = float(i);
      vec3 warm = readLayer(uv + k * stepUV, bg + k * stepBG);
      vec3 cool = readLayer(uv - k * stepUV, bg - k * stepBG);
      sum += vec3(k * warm.r, (3.0 - k) * (warm.g + cool.g), k * cool.b);
    }
    float weight = (1.0 - depth / band) * smoothstep(0.0, uPixel, depth);
    base.rgb = mix(base.rgb, base.a * sum / vec3(6.0, 9.0, 6.0), weight * uLift);
  }
  if (depth > -LIP_OUTER - uPixel && depth < 4.5 + uPixel) {
    float facing = abs(dot(n, uLensLight.xy));
    float shine = facing * facing * facing;
    // Filter both sides of the original 0.58 px lip independently so the
    // outline keeps its weight as it moves across fractional pixels.
    float face = coverage(-depth);
    float lip = coverage(-depth - LIP_OUTER) - coverage(-depth + LIP_INNER);
    float bevel = rimCoverage(depth, 1.44);
    float shoulder = face * (1.0 - smoothstep(0.0, clamp(band, 0.01, 4.5), depth));
    base.rgb *= 1.0 - 0.055 * uLift * (1.0 - shine) * shoulder;
    float light = 0.18 * uLift * shine * (uLensLight.z * bevel + uLensLight.w * shoulder);
    base.rgb += (base.a - base.rgb) * light;
    base = mix(base, vec4(0.0, 0.0, 0.0, 1.0), 0.54 * uLift * lip);
  }
  outColor = base * uOpacity;
}
