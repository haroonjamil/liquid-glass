import { expect, test } from "vite-plus/test";
import { runKey, type TextStyle } from "../src/capture/text";

const style: TextStyle = {
  font: "16px system-ui",
  size: 16,
  color: "rgb(255, 255, 255)",
  letterSpacing: 0,
  wordSpacing: 0,
  transform: "none",
  direction: "ltr",
  align: "start",
  justify: false,
  whiteSpace: "normal",
  stretch: "normal",
  caps: "normal",
  kerning: "auto",
  tabSize: 8,
  shadows: [],
  decorations: [],
  key: "16px|white",
};

const runAt = (x: number, subpixel?: boolean) => ({
  text: "Movies",
  style,
  box: { x, y: 10, width: 64, height: 20 },
  zoom: 1,
  dpr: 1,
  fill: false,
  subpixel,
});

test("in-glass labels keep quarter-pixel phase keys", () => {
  expect(runKey(runAt(10.0, true))).not.toBe(runKey(runAt(10.25, true)));
  expect(runKey(runAt(10.0))).not.toBe(runKey(runAt(10.25)));
});

test("backdrop text reuses one cache key across horizontal slides", () => {
  expect(runKey(runAt(10.0, false))).toBe(runKey(runAt(10.25, false)));
  expect(runKey(runAt(10.0, false))).toBe(runKey(runAt(10.5, false)));
  expect(runKey(runAt(10.0, false))).toBe(runKey(runAt(10.75, false)));
});
