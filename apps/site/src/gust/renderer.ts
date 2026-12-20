import type { Look, Piece } from "./season";

/** The part of the page the canvas covers, in CSS pixels. */
interface Frame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const vertex = ({ bend, shapes }: Look) => `#version 300 es
in vec2 corner;
uniform vec4 view;
uniform vec2 at;
uniform mat3 turn;
uniform float size, shape, blur;
out vec2 uv;
out vec3 normal;
${bend}

void main() {
  vec2 p = corner * 2.0 - 1.0;
  vec3 c = bend(p);
  normal = turn * cross(bend(p + vec2(0.02, 0)) - c, bend(p + vec2(0, 0.02)) - c);
  vec3 q = turn * c * size;
  vec2 s = at - view.xy + q.xy * 900.0 / (900.0 - q.z);
  gl_Position = vec4(s / view.zw * vec2(2, -2) + vec2(-1, 1), 0, 1);
  uv = vec2((corner.x + shape) / ${shapes}.0, corner.y);
}`;

const fragment = ({ paint }: Look) => `#version 300 es
precision highp float;
in vec2 uv;
in vec3 normal;
uniform sampler2D shapes;
uniform mat3 turn;
uniform vec3 color;
uniform float shape, blur, alpha;
out vec4 result;
// From the top left, toward the viewer.
const vec3 LIGHT = vec3(-0.428, -0.685, 0.59);
${paint}

void main() {
  vec4 c = paint();
  result = vec4(c.rgb, 1) * c.a * alpha;
}`;

const CELL = 256;
const GRID = 14;

/** Draws a season's pieces, or returns null where WebGL2 isn't available. */
export function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { depth: false, antialias: true });
  if (!gl) return null;

  // A grid fine enough to bend.
  const corners: number[] = [];
  for (let i = 0; i < GRID * GRID; i++) {
    const [x, y] = [i % GRID, Math.floor(i / GRID)];
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [0, 1],
      [1, 0],
      [1, 1],
    ] as const) {
      corners.push((x + dx) / GRID, (y + dy) / GRID);
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(corners), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const prepare = (look: Look) => {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex(look)],
      [gl.FRAGMENT_SHADER, fragment(look)],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, "corner");
    gl.linkProgram(program);
    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const uniforms = {
      view: uniform("view"),
      at: uniform("at"),
      turn: uniform("turn"),
      size: uniform("size"),
      shape: uniform("shape"),
      color: uniform("color"),
      blur: uniform("blur"),
      alpha: uniform("alpha"),
    };

    const shapes = document.createElement("canvas");
    shapes.width = CELL * look.shapes;
    shapes.height = CELL;
    // Drawn in software: the GPU takes ten times as long to get ready for each kind of fill.
    const ctx = shapes.getContext("2d", { willReadFrequently: true })!;
    ctx.scale(CELL, CELL);
    look.draw(ctx);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shapes);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // Smaller levels smear a shape into its empty corners, which show as specks edge-on.
    gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 4);

    return { program, texture, ...uniforms };
  };
  const ready = new Map<Look, ReturnType<typeof prepare>>();
  let covered: Frame;

  return {
    /** Moves the canvas over a part of the page. */
    cover(frame: Frame) {
      covered = frame;
      const { x, y, width, height } = frame;
      const ratio = Math.min(devicePixelRatio, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      Object.assign(canvas.style, {
        left: `${x}px`,
        top: `${y}px`,
        width: `${width}px`,
        height: `${height}px`,
      });
    },
    draw(look: Look, pieces: readonly Piece[], time: number) {
      let use = ready.get(look);
      if (!use) ready.set(look, (use = prepare(look)));
      gl.useProgram(use.program);
      gl.bindTexture(gl.TEXTURE_2D, use.texture);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform4f(use.view, covered.x, covered.y, covered.width, covered.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const { shape, color, size, blur = 0, pose } of pieces) {
        const now = pose(time);
        if (!now?.alpha) continue;
        const extent = size / 1.2;
        gl.uniform2f(use.at, now.x, now.y);
        gl.uniformMatrix3fv(use.turn, false, now.turn.flat());
        gl.uniform1f(use.size, extent);
        gl.uniform1f(use.shape, shape);
        gl.uniform3fv(use.color, color);
        gl.uniform1f(use.blur, blur / extent);
        gl.uniform1f(use.alpha, now.alpha);
        gl.drawArrays(gl.TRIANGLES, 0, corners.length / 2);
      }
    },
    dispose() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
