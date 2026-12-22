// @vitest-environment jsdom
import { expect, test } from "vite-plus/test";
import { createBoost } from "../src/scene/ios/boost";
import { boostClass, boostMarkClass } from "../src/scene/styles";

test("the boost is one animated pixel and never scrolls anything", () => {
  const scrolled: Element[] = [];
  Object.assign(Element.prototype, {
    scrollTo(this: Element) {
      scrolled.push(this);
    },
  });
  const boost = createBoost();
  const marks = () => document.querySelectorAll(`.${boostMarkClass}`).length;
  expect(marks()).toBe(0);
  boost.start();
  boost.start();
  expect(marks()).toBe(1);
  boost.rest();
  expect(marks()).toBe(0);
  boost.start();
  expect(marks()).toBe(1);
  expect(scrolled).toEqual([]);
  boost.remove();
  expect(document.querySelector(`.${boostClass}`)).toBeNull();
});
