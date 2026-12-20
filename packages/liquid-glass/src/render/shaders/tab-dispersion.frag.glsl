#version 300 es
precision highp float;

// The input is the finished, premultiplied tab bar. Each spectral sample
// must see the same warped letters, silhouette and highlights as the eye.
uniform sampler2D uBar;
uniform sampler2D uBackdrop;
uniform vec4 uFragToLocal;
uniform vec4 uLocalToBackdrop;
uniform vec2 uOrigin;
uniform vec4 uLens; // centre, half extents in local points
uniform float uLift;
uniform float uOpacity;
uniform float uPixel;
out vec4 outColor;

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
  vec2 rel = p - uLens.xy;
  float radius = min(uLens.z, uLens.w);
  vec2 spine = uLens.zw - radius;
  vec2 radial = rel - clamp(rel, -spine, spine);
  float dist = length(radial);
  float depth = radius - dist;
  float band = radius * 0.4;
  if (depth > 0.0 && depth < band) {
    vec2 n = radial / max(dist, 1e-4);
    // Rotate the sampling axis 15 degrees before exchanging x and y.
    // Across the top the red image trails to the right, along the left
    // side it trails down. The order reverses at the opposite edge.
    vec2 axis = mat2(-0.258819, 0.965926, 0.965926, 0.258819) * n;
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
  // A dark outer lip bounds the dispersed image on bright backdrops.
  float lip = 1.0 - smoothstep(0.29 - 0.65 * uPixel, 0.29 + 0.65 * uPixel, abs(depth + 0.18));
  float shade = 0.54 * uLift * lip;
  outColor = mix(base, vec4(0.0, 0.0, 0.0, 1.0), shade) * uOpacity;
}
