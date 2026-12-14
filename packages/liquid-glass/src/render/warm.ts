import type { GL } from "./gl";
import blurFragment from "./shaders/frost-blur.frag.glsl?raw";
import downFragment from "./shaders/frost-down.frag.glsl?raw";
import fullscreenVertex from "./shaders/fullscreen.vert.glsl?raw";
import glassFragment from "./shaders/glass.frag.glsl?raw";
import itemsFragment from "./shaders/items.frag.glsl?raw";
import itemsVertex from "./shaders/items.vert.glsl?raw";
import measureFragment from "./shaders/measure.frag.glsl?raw";

/** The programs the renderer compiles when it's made, as vertex and fragment source. */
const PROGRAMS = [
  [fullscreenVertex, glassFragment],
  [fullscreenVertex, downFragment],
  [fullscreenVertex, blurFragment],
  [fullscreenVertex, measureFragment],
  [itemsVertex, itemsFragment],
] as const;

const POLL_MS = 16;

/**
 * Compiles the renderer's programs off the GPU process's main thread, resolving once they're
 * linked. Chromium compiles shaders on the thread that composites every page, so the renderer's
 * own compile (which waits on each status) can freeze the whole page for seconds on a cold GPU
 * cache. With `KHR_parallel_shader_compile` the work runs on a thread of its own, and the
 * browser's program cache then serves the renderer's compile of the same source in milliseconds.
 * Without the extension this resolves at once and the renderer compiles as before.
 */
export function warmShaders(gl: GL): Promise<void> {
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  if (!parallel) return Promise.resolve();
  const made = PROGRAMS.map(([vertex, fragment]) => {
    const program = gl.createProgram();
    const shaders = [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ].map(([type, source]) => {
      const shader = gl.createShader(type as number);
      if (shader) {
        gl.shaderSource(shader, source as string);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      return shader;
    });
    gl.linkProgram(program);
    return { program, shaders };
  });
  return new Promise((resolve) => {
    const poll = () => {
      const done =
        gl.isContextLost() ||
        made.every(({ program }) =>
          gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR),
        );
      if (!done) {
        setTimeout(poll, POLL_MS);
        return;
      }
      // Failures are left for the renderer's own compile to report, with its logs.
      for (const { program, shaders } of made) {
        for (const shader of shaders) gl.deleteShader(shader);
        gl.deleteProgram(program);
      }
      resolve();
    };
    poll();
  });
}
