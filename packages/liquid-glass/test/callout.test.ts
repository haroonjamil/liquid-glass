import { expect, test } from "vite-plus/test";
import { tipRect } from "../src/react/callout";

const size = { width: 400, height: 300 };
const at = (x: number, y: number) => ({ x: x - 20, y: y - 20, width: 40, height: 40 });

test("the tip sits on the edge facing what it points at, centred on it", () => {
  expect(tipRect(size, 22, at(200, -30))).toEqual({ x: 195, y: -11, width: 10, height: 12 });
  expect(tipRect(size, 22, at(100, 340))).toEqual({ x: 95, y: 299, width: 10, height: 12 });
  expect(tipRect(size, 22, at(-30, 150))).toEqual({ x: -11, y: 145, width: 12, height: 10 });
  expect(tipRect(size, 22, at(440, 150))).toEqual({ x: 399, y: 145, width: 12, height: 10 });
});

test("the tip stays clear of the corners", () => {
  expect(tipRect(size, 22, at(390, -30))?.x).toBe(400 - 22 - 5);
  expect(tipRect(size, 22, at(5, -60))?.x).toBe(22 - 5);
});

test("a target over the callout gets no tip", () => {
  expect(tipRect(size, 22, at(200, 150))).toBeNull();
});
