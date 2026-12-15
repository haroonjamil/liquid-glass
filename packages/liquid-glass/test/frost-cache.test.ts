import { expect, test } from "vite-plus/test";
import { FrostCache, gaussianWeights, joinExact, uncovered } from "../src/render/frost";
import type { Box } from "../src/render/rect";
import { recordingGl } from "./gl-stub";

const VIEW = { width: 800, height: 600 };

function setup() {
  const recording = recordingGl();
  const cache = new FrostCache(recording.gl);
  const target = { texture: {}, framebuffer: {}, width: 800, height: 600 };
  const source = (signature: string) => ({
    target,
    signature,
    valid: [[0, 0, 800, 600] as Box],
  });
  /** The scissor of each pass drawn since the last call: [x, y, width, height]. */
  const passes = () => {
    const out: number[][] = [];
    let scissor: number[] = [];
    for (const call of recording.calls) {
      if (call.name === "scissor") scissor = call.args as number[];
      if (call.name === "drawArrays") out.push(scissor);
    }
    recording.calls.length = 0;
    return out;
  };
  return { recording, cache, source, passes };
}

// Sigma 8 CSS px: 3.2 px cells, 7 taps, a 250 × 188 cell texture.
test("glass moving inside what was frosted blurs nothing, and moving out blurs only the new strip", () => {
  const { cache, source, passes } = setup();
  const page = source("a");
  cache.ensure("page", page, 8, 1.4, [[100, 100, 200, 150]], VIEW);
  // Downsample, across, down: the need and its 64 px margin, in cells.
  expect(passes().at(-1)).toEqual([11, 11, 72, 56]);
  cache.ensure("page", page, 8, 1.4, [[101, 100, 201, 150]], VIEW);
  expect(passes()).toHaveLength(0);
  // 100 px to the right: only the cells past what was blurred.
  cache.ensure("page", page, 8, 1.4, [[200, 100, 300, 150]], VIEW);
  const strip = passes();
  expect(strip).toHaveLength(3);
  expect(strip.at(-1)).toEqual([83, 11, 31, 56]);
  // Back where it started, and anywhere between: all still held.
  cache.ensure("page", page, 8, 1.4, [[100, 100, 200, 150]], VIEW);
  cache.ensure("page", page, 8, 1.4, [[150, 100, 250, 150]], VIEW);
  expect(passes()).toHaveLength(0);
  // A new backdrop blurs everything it needs again.
  cache.ensure("page", source("b"), 8, 1.4, [[100, 100, 200, 150]], VIEW);
  expect(passes().at(-1)).toEqual([11, 11, 72, 56]);
});

test("glass far apart shares one frost texture, blurred only around each", () => {
  const { recording, cache, source, passes } = setup();
  const near: Box = [100, 100, 200, 150];
  const far: Box = [600, 450, 700, 500];
  const first = cache.ensure("page", source("a"), 8, 1.4, [near, far], VIEW);
  // One frost texture, plus the downsample and across scratch.
  expect(recording.named("createTexture")).toHaveLength(3);
  const blurred = passes().filter((_, index) => index % 3 === 2);
  expect(blurred).toEqual([
    [11, 11, 72, 56],
    [167, 120, 72, 57],
  ]);
  // The two clusters moving apart or together keep the same texture.
  const again = cache.ensure("page", source("a"), 8, 1.4, [far], VIEW);
  expect(again.texture).toBe(first.texture);
  expect(passes()).toHaveLength(0);
});

test("frosts of one size share their scratch targets; only the blurred texture is their own", () => {
  const { recording, cache, source } = setup();
  const need: Box[] = [[100, 100, 200, 150]];
  cache.ensure("page", source("a"), 8, 1.4, need, VIEW);
  expect(recording.named("createTexture")).toHaveLength(3);
  // Same sigma (so the same cells), other gamma: one more texture.
  cache.ensure("page", source("a"), 8, 0.8, need, VIEW);
  expect(recording.named("createTexture")).toHaveLength(4);
  // Another sigma has other cells: its own scratch too.
  cache.ensure("page", source("a"), 12, 1.4, need, VIEW);
  expect(recording.named("createTexture")).toHaveLength(7);
  // Unused for long enough, everything goes.
  for (let frame = 0; frame < 121; frame += 1) cache.beginFrame();
  cache.sweep();
  expect(recording.named("deleteTexture")).toHaveLength(7);
});

test("the blur's weights are worked out once per frost, as the shader did per pixel", () => {
  const { recording, cache, source } = setup();
  cache.ensure("page", source("a"), 8, 1.4, [[100, 100, 200, 150]], VIEW);
  const upload = recording
    .named("uniform1fv")
    .find((call) => recording.uniformName(call.args[0]) === "uWeights");
  const weights = gaussianWeights(8 / 3.2);
  expect(upload?.args[1]).toEqual(weights);
  for (let tap = 1; tap <= 16; tap += 1)
    expect(weights[tap - 1]).toBeCloseTo(Math.exp((-0.5 * tap * tap) / 6.25), 6);
});

test("the cells no box holds are exactly what is left uncovered, and joins never grow a region", () => {
  let seed = 11;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * n);
  };
  const randomBox = (): Box => {
    const x = random(20);
    const y = random(20);
    return [x, y, x + 1 + random(12), y + 1 + random(12)];
  };
  const inside = (box: Box, x: number, y: number) =>
    x >= box[0] && x < box[2] && y >= box[1] && y < box[3];
  for (let round = 0; round < 200; round += 1) {
    let held: Box[] = [];
    for (let count = random(5); count > 0; count -= 1)
      for (const piece of uncovered(held, randomBox())) held = joinExact(held, piece);
    const box = randomBox();
    const pieces = uncovered(held, box);
    for (let x = 0; x < 34; x += 1) {
      for (let y = 0; y < 34; y += 1) {
        const wanted = inside(box, x, y) && !held.some((h) => inside(h, x, y));
        const covering = pieces.filter((piece) => inside(piece, x, y)).length;
        expect(covering).toBe(wanted ? 1 : 0);
        // Held boxes stay disjoint: no cell is claimed twice, so none is claimed unblurred.
        expect(held.filter((h) => inside(h, x, y)).length).toBeLessThanOrEqual(1);
      }
    }
  }
});
