import { expect, test } from "vite-plus/test";
import type { BoxItem, BitmapItem } from "../src/protocol";
import { Atlas } from "../src/render/atlas";
import { DisplayList, INSTANCE_FLOATS, KIND_SHADOW } from "../src/render/display-list";
import { ItemPainter } from "../src/render/painter";
import { recordingGl } from "./gl-stub";

function box(key: number, owner: number): BoxItem {
  return {
    kind: "box",
    key,
    owner,
    order: key,
    scroller: 0,
    clip: 0,
    opacity: 1,
    rect: { x: 10, y: 10, width: 50, height: 20 },
    radii: [4, 4, 4, 4],
    fill: [1, 1, 1, 0.5],
    border: [0, 0, 0, 0],
    borderColor: [0, 0, 0, 0],
    shadows: [],
  };
}

test("attributes are pointed at a run again only when it starts elsewhere", () => {
  const recording = recordingGl();
  const atlas = new Atlas(recording.gl);
  const list = new DisplayList();
  const items = (upsert: BoxItem[], reset = false) =>
    list.apply(
      {
        reset,
        scrollers: [],
        clips: [],
        upsert,
        remove: [],
        bitmaps: [],
        releaseBitmaps: [],
        backdrop: [0, 0, 0, 0],
      },
      atlas,
    );
  items([box(1, 0), box(2, 7)], true);
  const painter = new ItemPainter(recording.gl);
  painter.sync(list, atlas, list.clipVersion);
  painter.setFrame(new Float32Array(4), 1, () => new Float32Array(16));
  const target = { framebuffer: {}, width: 100, height: 100 };
  const options = { space: 0, localOrigin: [0, 0], scale: 1, region: [0, 0, 100, 100] } as const;
  const pointers = () => {
    const count = recording.named("vertexAttribPointer").length;
    recording.calls.length = 0;
    return count;
  };
  pointers();
  painter.paint(0, target, options, atlas);
  expect(pointers()).toBe(8);
  painter.paint(0, target, options, atlas);
  expect(pointers()).toBe(0);
  // The surface's items start at another instance.
  painter.paint(7, target, options, atlas);
  expect(pointers()).toBe(8);
  // New instance data in the same buffer: what points into it stays good.
  items([box(3, 7)]);
  painter.sync(list, atlas, list.clipVersion);
  painter.paint(7, target, options, atlas);
  // The samplers and paint settings are still current.
  expect(recording.named("uniform1i")).toHaveLength(0);
  expect(recording.named("uniform2f")).toHaveLength(0);
  painter.paint(7, target, { ...options, space: 1 }, atlas);
  expect(recording.named("uniform1i").map((call) => recording.uniformName(call.args[0]))).toEqual([
    "uSpace",
  ]);
  expect(pointers()).toBe(0);
});

test("per-frame tables are uploaded only when a paint reads them", () => {
  const recording = recordingGl();
  const atlas = new Atlas(recording.gl);
  const list = new DisplayList();
  list.apply(
    {
      reset: true,
      scrollers: [],
      clips: [],
      upsert: [box(1, 0), box(2, 7)],
      remove: [],
      bitmaps: [],
      releaseBitmaps: [],
      backdrop: [0, 0, 0, 0],
    },
    atlas,
  );
  const painter = new ItemPainter(recording.gl);
  painter.sync(list, atlas, list.clipVersion);
  const uploads = () => {
    const count = recording.named("texSubImage2D").length;
    recording.calls.length = 0;
    return count;
  };
  uploads();
  let built = 0;
  const owners = () => {
    built += 1;
    return new Float32Array(16);
  };
  const scroll = new Float32Array(4);
  // Frames that paint nothing upload nothing and build no owner table.
  for (let frame = 0; frame < 3; frame += 1) painter.setFrame(scroll, 1, owners);
  expect(uploads()).toBe(0);
  const target = { framebuffer: {}, width: 100, height: 100 };
  const options = {
    space: 0,
    localOrigin: [0, 0],
    scale: 1,
    region: [0, 0, 100, 100],
  } as const;
  // The page's items read the scroll table, never the owner table.
  painter.paint(0, target, options, atlas);
  expect(uploads()).toBe(1);
  expect(built).toBe(0);
  // Same scroll version: nothing to upload again.
  painter.setFrame(scroll, 1, owners);
  painter.paint(0, target, options, atlas);
  expect(uploads()).toBe(0);
  // A surface's items need the owner table, built once per frame however often it paints.
  painter.paint(7, target, options, atlas);
  painter.paint(7, target, options, atlas);
  expect(uploads()).toBe(1);
  expect(built).toBe(1);
  // Scrolled: the scroll table goes up again on the next paint.
  painter.setFrame(new Float32Array(4).fill(3), 2, owners);
  painter.paint(0, target, options, atlas);
  expect(uploads()).toBe(1);
});

test("in-place page item updates use bufferSubData without wiping VAOs or re-uploading clips", () => {
  const recording = recordingGl();
  const atlas = new Atlas(recording.gl);
  const list = new DisplayList();
  const apply = (upsert: BoxItem[], reset = false) =>
    list.apply(
      {
        reset,
        scrollers: [],
        clips: [],
        upsert,
        remove: [],
        bitmaps: [],
        releaseBitmaps: [],
        backdrop: [0, 0, 0, 0],
      },
      atlas,
    );
  apply([box(1, 0), box(2, 0), box(3, 0)], true);
  const painter = new ItemPainter(recording.gl);
  painter.sync(list, atlas, list.clipVersion);
  painter.setFrame(new Float32Array(4), 1, () => new Float32Array(16));
  const target = { framebuffer: {}, width: 100, height: 100 };
  const options = { space: 0, localOrigin: [0, 0], scale: 1, region: [0, 0, 100, 100] } as const;
  painter.paint(0, target, options, atlas);
  recording.calls.length = 0;

  // Update item 2 in place (color/rect change, same order & shadow count): bufferSubData only!
  apply([{ ...box(2, 0), fill: [0, 1, 0, 1], rect: { x: 25, y: 15, width: 60, height: 22 } }]);
  painter.sync(list, atlas, list.clipVersion);
  painter.paint(0, target, options, atlas);

  expect(recording.named("bufferData")).toHaveLength(0);
  expect(recording.named("bufferSubData")).toHaveLength(1);
  expect(recording.named("deleteVertexArray")).toHaveLength(0);
  expect(recording.named("vertexAttribPointer")).toHaveLength(0);
  // Clip table did not change, so no clip texSubImage2D upload happened.
  expect(recording.named("texSubImage2D")).toHaveLength(0);
});

test("single-row data textures upload only their live texel width", () => {
  const recording = recordingGl();
  const atlas = new Atlas(recording.gl);
  const list = new DisplayList();
  list.apply(
    {
      reset: true,
      scrollers: [],
      clips: [],
      upsert: [box(1, 0)],
      remove: [],
      bitmaps: [],
      releaseBitmaps: [],
      backdrop: [0, 0, 0, 0],
    },
    atlas,
  );
  const painter = new ItemPainter(recording.gl);
  painter.sync(list, atlas, list.clipVersion);
  recording.calls.length = 0;
  painter.setFrame(new Float32Array(8), 2, () => new Float32Array(16));
  painter.paint(
    0,
    { framebuffer: {}, width: 100, height: 100 },
    { space: 0, localOrigin: [0, 0], scale: 1, region: [0, 0, 100, 100] },
    atlas,
  );
  // 2 scroller texels (8 floats) should upload width=2, height=1 instead of full 1024-wide row.
  const sub = recording.named("texSubImage2D");
  expect(sub).toHaveLength(1);
  expect(sub[0]?.args.slice(4, 6)).toEqual([2, 1]);
});

test("the shadow mask uses the original box and clip even with offset, spread and translucent fill", () => {
  const recording = recordingGl();
  const atlas = new Atlas(recording.gl);
  const list = new DisplayList();
  const item: BoxItem = {
    ...box(1, 0),
    rect: { x: 8.25, y: 1.75, width: 40.5, height: 23.5 },
    radii: [4, 5, 6, 7],
    shadows: [{ x: 2, y: -3, blur: 10, spread: 1, color: [0, 0, 0, 0.25] }],
    clip: 1,
  };
  list.apply(
    {
      reset: true,
      scrollers: [],
      clips: [{ id: 1, parent: 0, scroller: 0, rect: item.rect, radii: item.radii }],
      upsert: [item],
      remove: [],
      bitmaps: [],
      releaseBitmaps: [],
      backdrop: [0, 0, 0, 0],
    },
    atlas,
  );
  const { data } = list.instances(atlas);
  // Only fully covered shadow pixels can ignore the clip. Its coverage must
  // be measured against the same rounded box that the next instance draws.
  expect(data.subarray(0, 8)).toEqual(data.subarray(INSTANCE_FLOATS, INSTANCE_FLOATS + 8));
  expect(Array.from(data.subarray(12, 16))).toEqual([5, 1, 2, -3]);
  expect(data[20]).toBe(KIND_SHADOW);
  expect(data[21]).toBe(0);
  expect(data[INSTANCE_FLOATS + 21]).toBe(0);
});

test("overlapping bitmaps alternate pages in paint order in a single draw per set of pages", () => {
  const recording = recordingGl();
  const atlas = new Atlas(recording.gl);
  const list = new DisplayList();
  // Each image occupies a page of its own. The fifth needs another set of samplers.
  const bitmaps = [0, 1, 2, 3, 4].map((id) => ({
    id,
    image: { width: 4096, height: 4096, close() {} },
    snapshot: false,
  }));
  const order = [0, 1, 0, 2, 3, 4, 0];
  const upsert = order.map((bitmap, key) => ({
    ...box(key, 0),
    kind: "bitmap" as const,
    bitmap,
    source: { x: 0, y: 0, width: 20, height: 20 },
  }));
  const painter = new ItemPainter(recording.gl);
  const apply = (items: BitmapItem[], reset = false) => {
    list.apply(
      {
        reset,
        scrollers: [],
        clips: [],
        upsert: items,
        remove: [],
        bitmaps: reset ? bitmaps : [],
        releaseBitmaps: [],
        backdrop: [0, 0, 0, 0],
      },
      atlas,
    );
    painter.sync(list, atlas, list.clipVersion);
  };
  apply(upsert, true);
  const { data, groups } = list.instances(atlas);
  expect(groups.get(0)?.runs).toEqual([
    { start: 0, count: 5, page: 0 },
    { start: 5, count: 1, page: 4 },
    { start: 6, count: 1, page: 0 },
  ]);
  expect(order.map((_, i) => data[i * INSTANCE_FLOATS + 14])).toEqual([0, 1, 0, 2, 3, 0, 0]);
  painter.setFrame(new Float32Array(4), 1, () => new Float32Array(8));
  const counts = () => {
    recording.calls.length = 0;
    painter.paint(
      0,
      { framebuffer: {}, width: 100, height: 100 },
      { space: 0, localOrigin: [0, 0], scale: 1, region: [0, 0, 100, 100] },
      atlas,
    );
    return recording.named("drawArraysInstanced").map((call) => call.args[3]);
  };
  expect(counts()).toEqual([5, 1, 1]);
  // The fifth page moving out of the paint lets the surrounding draws join.
  apply([{ ...upsert[5], rect: { x: 500, y: 0, width: 1, height: 1 } }]);
  expect(counts()).toEqual([7]);
});
