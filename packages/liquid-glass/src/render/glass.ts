import type { Material, Shape, SurfaceFrame } from "../protocol";
import type { Frost } from "./frost";
import {
  abortProgram,
  beginProgram,
  finishProgram,
  type GL,
  type PendingProgram,
  uniforms,
} from "./gl";
import { type Box, fromRect, union, EMPTY } from "./rect";
import fullscreenVertex from "./shaders/fullscreen.vert.glsl?raw";
import glassFragment from "./shaders/glass.frag.glsl?raw";

export const MAX_SHAPES = 8;

/** Merging, in CSS px: shapes start melting 7.33 px apart and fully merge at a 24 px radius. */
const MERGE_START_GAP = 7.33;
const MERGE_MAX_RADIUS = 24;

const UNIFORMS = [
  "uFragToLocal",
  "uLocalToBackdrop",
  "uLocalToFrost",
  "uPixel",
  "uBackdrop",
  "uFrost",
  "uFrosted",
  "uInvFrostGamma",
  "uLabels",
  "uLabeled",
  "uLabelMap",
  "uSelectionColor",
  "uBodyEnd",
  "uLensEnd",
  "uThumbKind",
  "uPillEnd",
  "uBox",
  "uRadii",
  "uShape",
  "uShapeTint",
  "uShapeLight",
  "uSmoothing",
  "uOptics",
  "uParams",
  "uFace",
  "uLighting",
  "uSharp",
  "uLight",
  "uTint",
  "uShadow",
  "uOpacity",
] as const;

const UNIT_BACKDROP = 0;
const UNIT_FROST = 1;
const UNIT_LABELS = 2;

/** Shapes in the order the shader wants them: bodies, then lenses and thumbs, then pills. */
export interface ShapeSet {
  readonly shapes: readonly Shape[];
  readonly bodyEnd: number;
  readonly lensEnd: number;
  /** Merge radius of each shape with the shapes before it in its group. */
  readonly merge: readonly number[];
}

const ONE_BODY_MERGE: readonly number[] = [0];

export function arrangeShapes(surface: SurfaceFrame): ShapeSet {
  const only = surface.shapes.length === 1 ? surface.shapes[0] : undefined;
  if (only && only.role === "body" && visible(only)) {
    return { shapes: surface.shapes, bodyEnd: 1, lensEnd: 1, merge: ONE_BODY_MERGE };
  }
  const shapes: Shape[] = [];
  let bodies = 0;
  let lenses = 0;
  for (const shape of surface.shapes) {
    if (shape.role !== "body" || !visible(shape)) continue;
    bodies += 1;
    if (shapes.length < MAX_SHAPES) shapes.push(shape);
  }
  for (const shape of surface.shapes) {
    if (
      (shape.role !== "lens" && shape.role !== "thumb" && shape.role !== "slider") ||
      !visible(shape)
    )
      continue;
    lenses += 1;
    if (shapes.length < MAX_SHAPES) shapes.push(shape);
  }
  for (const shape of surface.shapes) {
    if (shape.role !== "pill" || !visible(shape)) continue;
    if (shapes.length < MAX_SHAPES) shapes.push(shape);
  }
  const bodyEnd = Math.min(bodies, MAX_SHAPES);
  const lensEnd = Math.min(bodies + lenses, MAX_SHAPES);
  const merge = shapes.map((shape, index) => {
    const first = index < bodyEnd ? 0 : index < lensEnd ? bodyEnd : lensEnd;
    let radius = 0;
    for (let other = first; other < index; other += 1) {
      const before = shapes[other];
      if (before) radius = Math.max(radius, mergeRadius(before, shape));
    }
    return radius;
  });
  return { shapes, bodyEnd, lensEnd, merge };
}

function visible(shape: Shape): boolean {
  return shape.alpha > 0 && shape.rect.width > 0 && shape.rect.height > 0;
}

/**
 * How much two shapes melt: nothing while they are more than the start gap apart, then a
 * radius that eases up to its largest as the gap closes. The start gap scales with the
 * largest radius, so smaller merges start closer.
 */
function mergeRadius(a: Shape, b: Shape): number {
  const largest = Math.min(a.merge, b.merge, MERGE_MAX_RADIUS * 4);
  if (largest <= 0) return 0;
  const start = (MERGE_START_GAP * largest) / MERGE_MAX_RADIUS;
  const dx =
    Math.abs(a.rect.x + a.rect.width / 2 - (b.rect.x + b.rect.width / 2)) -
    (a.rect.width + b.rect.width) / 2;
  const dy =
    Math.abs(a.rect.y + a.rect.height / 2 - (b.rect.y + b.rect.height / 2)) -
    (a.rect.height + b.rect.height) / 2;
  const gap = Math.max(dx, dy);
  if (a.taperMerge && b.taperMerge && gap > 0) {
    // At the midpoint the smooth minimum is gap/2 - radius/4. The bridge
    // breaks at radius = 2*gap. Approach that threshold quadratically so
    // its width shrinks steadily, then ease the detached tips back to round.
    const pinch = start * 0.8;
    if (gap < pinch) return 2 * gap + largest * (1 - gap / pinch) ** 2;
    const remaining = Math.max(0, (start - gap) / (start - pinch));
    return 2 * pinch * remaining * remaining * (3 - 2 * remaining);
  }
  const t = Math.min(1, Math.max(0, (start - gap) / start));
  return largest * t * t * (3 - 2 * t);
}

/**
 * Where a surface reads its backdrop, in its local CSS px: every shape with room for the
 * colour fringes and for a lens that shows a little more than it covers.
 */
export function readBounds(set: ShapeSet): Box {
  let box: Box = EMPTY;
  for (const shape of set.shapes) {
    const r = shape.rect;
    const magnify = Math.max(shape.magnify, 0.05);
    const overshoot = magnify < 1 ? (1 / magnify - 1) * Math.max(r.width, r.height) * 0.5 : 0;
    // Conservative bounds for outward bend and dispersion on either shoulder.
    const bend =
      shape.role === "lens" ? (0.055 + 0.046) * Math.min(r.width, r.height) * shape.lift : 0;
    const margin = 4 + overshoot + bend;
    box = union(
      box,
      fromRect(r.x - margin, r.y - margin, r.width + 2 * margin, r.height + 2 * margin),
    );
  }
  return box;
}

/** Whether drawing `set` needs the extended program: it has lenses, thumbs or pills. */
export function isExtended(set: ShapeSet): boolean {
  return set.lensEnd !== set.bodyEnd || set.shapes.length !== set.lensEnd;
}

/** Frost is averaged in a gamma that favours the lighter (light) or darker (dark) detail. */
export function frostGamma(material: Material): number {
  return material.appearance === "dark" ? 0.8 : 1.4;
}

export interface GlassDraw {
  readonly surface: SurfaceFrame;
  readonly set: ShapeSet;
  /** Output framebuffer (null: the canvas) and its size in device px. */
  readonly framebuffer: WebGLFramebuffer | null;
  readonly targetWidth: number;
  readonly targetHeight: number;
  /** Device-px region of the target to draw, top row first for framebuffers, GL order for the canvas. */
  readonly scissor: Box;
  /** local = gl_FragCoord.xy * xy + zw */
  readonly fragToLocal: readonly [number, number, number, number];
  readonly pixel: number;
  readonly backdrop: WebGLTexture;
  readonly viewport: { readonly width: number; readonly height: number };
  readonly frost: Frost | null;
  readonly labels: { texture: WebGLTexture; map: readonly [number, number, number, number] } | null;
  /** Blend over the target (composites) or replace it (the canvas, cleared first). */
  readonly blend: boolean;
  /**
   * How opaque to draw. The surface's own canvas is drawn opaque: CSS fades it with the
   * surface. Drawn into a higher surface's backdrop, it carries the surface's opacity.
   */
  readonly opacity: number;
  /**
   * A hash of `surface.material` (see renderer.ts), so a draw can tell an equal material in
   * another object apart from a different one without comparing every field.
   */
  readonly materialLo?: number;
  readonly materialHi?: number;
}

const extendedFragment = glassFragment.replace(
  /^(#version 300 es\r?\n)/,
  "$1#define GLASS_EXTENDED\n",
);

interface GlassProgram {
  readonly program: WebGLProgram;
  readonly u: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  /** Uniform values the program holds from the last draw of a batch that set them. */
  readonly held: HeldUniforms;
}

/** Uniform values a program holds; NaN or null: unknown, so the next draw sets them. */
interface HeldUniforms {
  pixel: number;
  opacity: number;
  frosted: number;
  frostGamma: number;
  labeled: number;
  labelMap0: number;
  labelMap1: number;
  labelMap2: number;
  labelMap3: number;
  bodyEnd: number;
  lensEnd: number;
  pillEnd: number;
  thumbKind: number;
  material: Material | null;
  materialLo: number | undefined;
  materialHi: number | undefined;
}

function unknownUniforms(): HeldUniforms {
  return {
    pixel: Number.NaN,
    opacity: Number.NaN,
    frosted: Number.NaN,
    frostGamma: Number.NaN,
    labeled: Number.NaN,
    labelMap0: Number.NaN,
    labelMap1: Number.NaN,
    labelMap2: Number.NaN,
    labelMap3: Number.NaN,
    bodyEnd: Number.NaN,
    lensEnd: Number.NaN,
    pillEnd: Number.NaN,
    thumbKind: Number.NaN,
    material: null,
    materialLo: undefined,
    materialHi: undefined,
  };
}

function forgetUniforms(held: HeldUniforms): void {
  held.pixel = Number.NaN;
  held.opacity = Number.NaN;
  held.frosted = Number.NaN;
  held.frostGamma = Number.NaN;
  held.labeled = Number.NaN;
  held.labelMap0 = Number.NaN;
  held.labelMap1 = Number.NaN;
  held.labelMap2 = Number.NaN;
  held.labelMap3 = Number.NaN;
  held.bodyEnd = Number.NaN;
  held.lensEnd = Number.NaN;
  held.pillEnd = Number.NaN;
  held.thumbKind = Number.NaN;
  held.material = null;
  held.materialLo = undefined;
  held.materialHi = undefined;
}

/** Whether two materials set the same material uniforms (see the end of `GlassPass.draw`). */
function sameMaterial(a: Material, b: Material): boolean {
  if (
    a.appearance !== b.appearance ||
    a.bezel !== b.bezel ||
    a.pull !== b.pull ||
    a.falloff !== b.falloff ||
    a.dispersion !== b.dispersion ||
    a.sharp !== b.sharp ||
    a.rimSharp !== b.rimSharp ||
    (a.lightAngle ?? null) !== (b.lightAngle ?? null) ||
    a.lift !== b.lift ||
    a.gain !== b.gain ||
    a.curve !== b.curve ||
    a.saturation !== b.saturation ||
    a.shine !== b.shine ||
    a.sheen !== b.sheen ||
    a.hairline !== b.hairline ||
    a.hairlineCap !== b.hairlineCap ||
    a.dim !== b.dim
  )
    return false;
  const at = a.tint;
  const bt = b.tint;
  if (at !== bt) {
    if (!at || !bt) return false;
    if (at[0] !== bt[0] || at[1] !== bt[1] || at[2] !== bt[2] || at[3] !== bt[3]) return false;
  }
  const as = a.shadow;
  const bs = b.shadow;
  if (as === bs) return true;
  if (!as || !bs) return false;
  return (
    as.x === bs.x &&
    as.y === bs.y &&
    as.blur === bs.blur &&
    as.spread === bs.spread &&
    as.color[3] === bs.color[3]
  );
}

/**
 * GL state the last draw of a batch left, so the next skips setting it again. Only valid between
 * `beginBatch` and `endBatch`: other passes change it in between batches.
 */
interface Bound {
  program: GlassProgram | null;
  framebuffer: WebGLFramebuffer | null | undefined;
  scissor: boolean;
  targetWidth: number;
  targetHeight: number;
  blend: boolean | null;
  backdrop: WebGLTexture | null;
  frost: WebGLTexture | null;
  labels: WebGLTexture | null;
}

export class GlassPass {
  private readonly body: GlassProgram;
  private extended: GlassProgram | null = null;
  private pendingExtended: PendingProgram | null = null;
  private readonly box = new Float32Array(MAX_SHAPES * 4);
  private readonly radii = new Float32Array(MAX_SHAPES * 4);
  private readonly shape = new Float32Array(MAX_SHAPES * 4);
  private readonly tint = new Float32Array(MAX_SHAPES * 4);
  private readonly light = new Float32Array(MAX_SHAPES);
  private readonly smoothing = new Float32Array(MAX_SHAPES);
  private readonly empty: WebGLTexture;
  private batching = false;
  private readonly bound: Bound = {
    program: null,
    framebuffer: undefined,
    scissor: false,
    targetWidth: -1,
    targetHeight: -1,
    blend: null,
    backdrop: null,
    frost: null,
    labels: null,
  };

  /** Start compiling both glass variants without stalling on LINK_STATUS. */
  static begin(gl: GL): { body: PendingProgram; extended: PendingProgram } {
    return {
      body: beginProgram(gl, "glass", fullscreenVertex, glassFragment),
      extended: beginProgram(gl, "glass extended", fullscreenVertex, extendedFragment),
    };
  }

  constructor(
    private readonly gl: GL,
    pending?: { body: PendingProgram; extended: PendingProgram },
  ) {
    this.body = this.finish(
      pending?.body ?? beginProgram(gl, "glass", fullscreenVertex, glassFragment),
    );
    // Start compiling the extended variant in the background on ANGLE's compiler threads without
    // stalling startup on LINK_STATUS; `programFor()` validates it on first use.
    this.pendingExtended =
      pending?.extended ?? beginProgram(gl, "glass extended", fullscreenVertex, extendedFragment);
    this.empty = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.empty);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  private finish(pending: PendingProgram): GlassProgram {
    const gl = this.gl;
    const program = finishProgram(gl, pending);
    const u = uniforms(gl, program, UNIFORMS);
    // The samplers' units never change.
    gl.useProgram(program);
    gl.uniform1i(u.uBackdrop, UNIT_BACKDROP);
    gl.uniform1i(u.uFrost, UNIT_FROST);
    gl.uniform1i(u.uLabels, UNIT_LABELS);
    return { program, u, held: unknownUniforms() };
  }

  private programFor(set: ShapeSet): GlassProgram {
    if (!isExtended(set)) return this.body;
    if (!this.extended) {
      const pending =
        this.pendingExtended ??
        beginProgram(this.gl, "glass extended", fullscreenVertex, extendedFragment);
      this.pendingExtended = null;
      this.extended = this.finish(pending);
      // `finish()` called `useProgram(extended)`; clear cached program binding so `draw` stays in sync.
      this.bound.program = null;
    }
    return this.extended;
  }

  /**
   * Draws until `endBatch` follow one another with no other pass between them, so state they
   * share (target, program, textures) is set once.
   */
  beginBatch(): void {
    this.forget();
    this.batching = true;
  }

  endBatch(): void {
    this.batching = false;
    this.forget();
    this.gl.disable(this.gl.BLEND);
  }

  private forget(): void {
    const bound = this.bound;
    bound.program = null;
    bound.framebuffer = undefined;
    bound.scissor = false;
    bound.targetWidth = -1;
    bound.targetHeight = -1;
    bound.blend = null;
    bound.backdrop = null;
    bound.frost = null;
    bound.labels = null;
    forgetUniforms(this.body.held);
    if (this.extended) forgetUniforms(this.extended.held);
  }

  draw(d: GlassDraw): void {
    const gl = this.gl;
    const { surface, set } = d;
    const glass = this.programFor(set);
    const { program, u } = glass;
    const material = surface.material;
    const [x0, y0, x1, y1] = d.scissor;
    if (x1 <= x0 || y1 <= y0) return;
    if (!this.batching) this.forget();
    const bound = this.bound;

    if (bound.framebuffer !== d.framebuffer) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, d.framebuffer);
      bound.framebuffer = d.framebuffer;
      bound.targetWidth = -1;
    }
    if (bound.targetWidth !== d.targetWidth || bound.targetHeight !== d.targetHeight) {
      gl.viewport(0, 0, d.targetWidth, d.targetHeight);
      bound.targetWidth = d.targetWidth;
      bound.targetHeight = d.targetHeight;
    }
    if (!bound.scissor) {
      gl.enable(gl.SCISSOR_TEST);
      bound.scissor = true;
    }
    gl.scissor(x0, y0, x1 - x0, y1 - y0);
    if (bound.blend !== d.blend) {
      if (d.blend) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      } else {
        gl.disable(gl.BLEND);
      }
      bound.blend = d.blend;
    }
    if (bound.program !== glass) {
      gl.useProgram(program);
      bound.program = glass;
    }
    const held = glass.held;

    // Local CSS px to screen CSS px: a scale and an offset.
    const sx = (surface.size.width > 0 ? surface.screen.width / surface.size.width : 1) || 1;
    const sy = (surface.size.height > 0 ? surface.screen.height / surface.size.height : 1) || 1;
    const ox = surface.screen.x;
    const oy = surface.screen.y;
    gl.uniform4f(
      u.uFragToLocal,
      d.fragToLocal[0],
      d.fragToLocal[1],
      d.fragToLocal[2],
      d.fragToLocal[3],
    );
    const vw = d.viewport.width;
    const vh = d.viewport.height;
    gl.uniform4f(u.uLocalToBackdrop, sx / vw, sy / vh, ox / vw, oy / vh);
    if (held.pixel !== d.pixel) {
      gl.uniform1f(u.uPixel, d.pixel);
      held.pixel = d.pixel;
    }

    if (bound.backdrop !== d.backdrop) {
      gl.activeTexture(gl.TEXTURE0 + UNIT_BACKDROP);
      gl.bindTexture(gl.TEXTURE_2D, d.backdrop);
      bound.backdrop = d.backdrop;
    }
    const frost = d.frost?.texture ?? this.empty;
    if (bound.frost !== frost) {
      gl.activeTexture(gl.TEXTURE0 + UNIT_FROST);
      gl.bindTexture(gl.TEXTURE_2D, frost);
      bound.frost = frost;
    }
    const frosted = d.frost ? 1 : 0;
    if (held.frosted !== frosted) {
      gl.uniform1i(u.uFrosted, frosted);
      held.frosted = frosted;
    }
    if (d.frost) {
      const [fx, fy] = d.frost.uvScale;
      gl.uniform4f(u.uLocalToFrost, sx * fx, sy * fy, ox * fx, oy * fy);
      const gamma = d.frost.gamma;
      if (held.frostGamma !== gamma) {
        gl.uniform1f(u.uInvFrostGamma, 1 / gamma);
        held.frostGamma = gamma;
      }
    }
    const labels = d.labels?.texture ?? this.empty;
    if (bound.labels !== labels) {
      gl.activeTexture(gl.TEXTURE0 + UNIT_LABELS);
      gl.bindTexture(gl.TEXTURE_2D, labels);
      bound.labels = labels;
    }
    const bar = set.shapes[0];
    const accent = d.labels && bar?.selectionColor;
    const labeled = accent ? 2 : d.labels ? 1 : 0;
    if (accent) gl.uniform4f(u.uSelectionColor, accent[0], accent[1], accent[2], accent[3]);
    if (held.labeled !== labeled) {
      gl.uniform1i(u.uLabeled, labeled);
      held.labeled = labeled;
    }
    const map = d.labels?.map;
    // The texture is captured once at rest. Carry its labels with the moving bar
    // without modifying the DOM or having to repaint the texture on every frame.
    const rect = (accent || bar?.stretchLabels) && bar?.rect;
    const map0 = map ? map[0] * (rect ? surface.size.width / rect.width : 1) : 0;
    const map1 = map ? map[1] * (rect ? surface.size.height / rect.height : 1) : 0;
    const map2 = map ? map[2] - (rect ? rect.x * map0 : 0) : 0;
    const map3 = map ? map[3] - (rect ? rect.y * map1 : 0) : 0;
    if (
      held.labelMap0 !== map0 ||
      held.labelMap1 !== map1 ||
      held.labelMap2 !== map2 ||
      held.labelMap3 !== map3
    ) {
      gl.uniform4f(u.uLabelMap, map0, map1, map2, map3);
      held.labelMap0 = map0;
      held.labelMap1 = map1;
      held.labelMap2 = map2;
      held.labelMap3 = map3;
    }

    // The shader reads shapes [0, count) only, so only those are written and uploaded.
    const count = set.shapes.length;
    const box = this.box;
    const radii = this.radii;
    const shapeData = this.shape;
    const tint = this.tint;
    for (let i = 0; i < count; i += 1) {
      const shape = set.shapes[i]!;
      const r = shape.rect;
      const o = i * 4;
      box[o] = r.x + r.width / 2;
      box[o + 1] = r.y + r.height / 2;
      box[o + 2] = r.width / 2;
      box[o + 3] = r.height / 2;
      const corners = shape.radii;
      radii[o] = corners[0];
      radii[o + 1] = corners[1];
      radii[o + 2] = corners[2];
      radii[o + 3] = corners[3];
      shapeData[o] = Math.min(1, Math.max(0, shape.lift));
      shapeData[o + 1] = shape.magnify > 0 ? shape.magnify : 1;
      shapeData[o + 2] = Math.min(1, shape.alpha);
      shapeData[o + 3] = set.merge[i] ?? 0;
      const color = shape.tint;
      tint[o] = color ? color[0] : 0;
      tint[o + 1] = color ? color[1] : 0;
      tint[o + 2] = color ? color[2] : 0;
      tint[o + 3] = color ? color[3] : 0;
      this.light[i] = Math.min(1, Math.max(0, shape.light));
      this.smoothing[i] = Math.min(1, Math.max(0, shape.smoothing ?? 1));
    }
    if (held.bodyEnd !== set.bodyEnd) {
      gl.uniform1i(u.uBodyEnd, set.bodyEnd);
      held.bodyEnd = set.bodyEnd;
    }
    if (held.lensEnd !== set.lensEnd) {
      gl.uniform1i(u.uLensEnd, set.lensEnd);
      held.lensEnd = set.lensEnd;
    }
    if (set.lensEnd > set.bodyEnd) {
      const role = set.lensEnd === set.bodyEnd + 1 ? set.shapes[set.bodyEnd]?.role : null;
      const thumbKind = role === "slider" ? 1 : role === "thumb" ? 2 : 0;
      if (held.thumbKind !== thumbKind) {
        gl.uniform1i(u.uThumbKind, thumbKind);
        held.thumbKind = thumbKind;
      }
    }
    if (held.pillEnd !== count) {
      gl.uniform1i(u.uPillEnd, count);
      held.pillEnd = count;
    }
    if (count > 0) {
      gl.uniform4fv(u.uBox, box, 0, count * 4);
      gl.uniform4fv(u.uRadii, radii, 0, count * 4);
      gl.uniform4fv(u.uShape, shapeData, 0, count * 4);
      gl.uniform4fv(u.uShapeTint, tint, 0, count * 4);
      gl.uniform1fv(u.uShapeLight, this.light, 0, count);
      gl.uniform1fv(u.uSmoothing, this.smoothing, 0, count);
    }

    const opacity = Math.min(1, Math.max(0, d.opacity));
    if (held.opacity !== opacity) {
      gl.uniform1f(u.uOpacity, opacity);
      held.opacity = opacity;
    }
    // Surfaces arrive as copies, so equal materials are usually different objects.
    const last = held.material;
    const holds =
      last === material ||
      (last !== null &&
        held.materialLo === d.materialLo &&
        held.materialHi === d.materialHi &&
        sameMaterial(last, material));
    if (!holds) {
      held.material = material;
      held.materialLo = d.materialLo;
      held.materialHi = d.materialHi;
      gl.uniform4f(
        u.uOptics,
        material.appearance === "dark" ? 1 : 0,
        Math.max(0, material.bezel),
        Math.max(0, material.pull),
        Math.max(0.5, material.falloff),
      );
      const shadow = material.shadow;
      gl.uniform3f(
        u.uParams,
        Math.min(1, Math.max(0, material.dispersion)),
        Math.min(1, Math.max(0, material.dim)),
        shadow ? shadow.color[3] : 0,
      );
      gl.uniform2f(u.uSharp, material.sharp, material.rimSharp);
      // Specular glass turns its highlights to the axis it is given; other glass is lit from above.
      const angle = material.lightAngle ?? null;
      gl.uniform2f(
        u.uLight,
        angle === null ? 0 : Math.cos(angle),
        angle === null ? -1 : Math.sin(angle),
      );
      gl.uniform4f(u.uFace, material.lift, material.gain, material.curve, material.saturation);
      gl.uniform4f(
        u.uLighting,
        material.shine,
        material.sheen,
        material.hairline,
        material.hairlineCap,
      );
      const glassTint = material.tint;
      if (glassTint) gl.uniform4f(u.uTint, glassTint[0], glassTint[1], glassTint[2], glassTint[3]);
      else gl.uniform4f(u.uTint, 0, 0, 0, 0);
      gl.uniform4f(
        u.uShadow,
        shadow?.x ?? 0,
        shadow?.y ?? 0,
        (shadow?.blur ?? 0) / 2,
        shadow?.spread ?? 0,
      );
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!this.batching) gl.disable(gl.BLEND);
  }

  dispose(): void {
    this.gl.deleteProgram(this.body.program);
    if (this.extended) this.gl.deleteProgram(this.extended.program);
    if (this.pendingExtended) {
      abortProgram(this.gl, this.pendingExtended);
      this.pendingExtended = null;
    }
    this.gl.deleteTexture(this.empty);
  }
}
