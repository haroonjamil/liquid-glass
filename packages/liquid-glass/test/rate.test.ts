// @vitest-environment jsdom
import { expect, test } from "vite-plus/test";
import { createDisplayRate } from "../src/scene/ios/rate";
import { rateClass, rateMarkClass } from "../src/scene/styles";

test("the display's rate is held by one animated pixel, which is there only meanwhile", () => {
  const marks = () => document.querySelectorAll(`.${rateMarkClass}`).length;
  const rate = createDisplayRate(document.body);
  expect(marks()).toBe(0);
  rate.hold();
  rate.hold();
  expect(marks()).toBe(1);
  // It is no content of the page: not for the glass, nor for a screen reader.
  const host = document.querySelector(`.${rateClass}`)!;
  expect(host.hasAttribute("data-lg-ignore")).toBe(true);
  expect(host.getAttribute("aria-hidden")).toBe("true");
  rate.release();
  expect(marks()).toBe(0);
  rate.hold();
  rate.destroy();
  expect(marks()).toBe(0);
  expect(host.isConnected).toBe(false);
});
