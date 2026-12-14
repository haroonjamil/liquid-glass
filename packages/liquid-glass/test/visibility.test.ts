import { expect, test } from "vite-plus/test";
import { isSurfaceVisible } from "../src/scene/surface";

const visibleStyle = { visibility: "visible", contentVisibility: "visible" };

test("visible elements pass with or without checkVisibility", () => {
  expect(isSurfaceVisible({}, visibleStyle)).toBe(true);
  expect(isSurfaceVisible({ checkVisibility: () => true }, visibleStyle)).toBe(true);
});

test("visibility: hidden and content-visibility: hidden are excluded", () => {
  const always = { checkVisibility: () => true };
  expect(isSurfaceVisible(always, { ...visibleStyle, visibility: "hidden" })).toBe(false);
  expect(isSurfaceVisible(always, { ...visibleStyle, visibility: "collapse" })).toBe(false);
  expect(isSurfaceVisible(always, { ...visibleStyle, contentVisibility: "hidden" })).toBe(false);
});

test("checkVisibility excludes hidden subtrees without ignoring opacity: 0", () => {
  let received: CheckVisibilityOptions | undefined;
  const hidden = {
    checkVisibility(options?: CheckVisibilityOptions) {
      received = options;
      return false;
    },
  };
  expect(isSurfaceVisible(hidden, visibleStyle)).toBe(false);
  expect(received).toEqual({ visibilityProperty: true, contentVisibilityAuto: true });
});
