import { expect, test } from "vite-plus/test";
import type { BoxItem } from "../src/protocol";
import { Atlas } from "../src/render/atlas";
import { DisplayList } from "../src/render/display-list";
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
  // New instance data: the same start is pointed at again.
  items([box(3, 7)]);
  painter.sync(list, atlas, list.clipVersion);
  painter.paint(7, target, options, atlas);
  // The samplers' units are set when the painter is made, not per paint.
  expect(recording.named("uniform1i").map((call) => recording.uniformName(call.args[0]))).toEqual([
    "uSpace",
    "uOnly",
  ]);
  expect(pointers()).toBe(8);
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
