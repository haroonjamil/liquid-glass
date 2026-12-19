import { afterEach, expect, test } from "vite-plus/test";
import { rankSurfaces, transformOnlyChange } from "../src/scene/stacking";

// ---------------------------------------------------------------------------------------------
// transformOnlyChange
// ---------------------------------------------------------------------------------------------

test("a transform value changing alone is transform-only", () => {
  expect(transformOnlyChange("transform: translateX(1px)", "transform: translateX(2px)")).toBe(
    true,
  );
  expect(
    transformOnlyChange(
      "position: absolute; transform: translate(1px, 2px); left: 0",
      "position: absolute; transform: translate(3px, 4px); left: 0",
    ),
  ).toBe(true);
  expect(
    transformOnlyChange("translate: 1px 2px; scale: 1", "translate: 5px 6px; scale: 1.5"),
  ).toBe(true);
  expect(transformOnlyChange("rotate: 10deg", "rotate: 20deg")).toBe(true);
  expect(transformOnlyChange("color: red", "color: red")).toBe(true);
  expect(transformOnlyChange(null, null)).toBe(true);
});

test("a transform appearing or going away is not transform-only (stacking may change)", () => {
  expect(transformOnlyChange("", "transform: translateX(1px)")).toBe(false);
  expect(transformOnlyChange(null, "transform: translateX(1px)")).toBe(false);
  expect(transformOnlyChange("transform: translateX(1px)", "")).toBe(false);
  expect(transformOnlyChange("transform: none", "transform: translateX(1px)")).toBe(false);
  expect(transformOnlyChange("transform: translateX(1px)", "transform: NONE")).toBe(false);
  expect(transformOnlyChange("scale: 2", "scale: none")).toBe(false);
});

test("values that may compute to none don't count as transformed", () => {
  expect(transformOnlyChange("transform: var(--a)", "transform: var(--b)")).toBe(false);
  expect(transformOnlyChange("transform: translateX(1px)", "transform: initial")).toBe(false);
  expect(transformOnlyChange("transform: unset", "transform: translateX(1px)")).toBe(false);
  expect(transformOnlyChange("transform: /* x */ none", "transform: translateX(1px)")).toBe(false);
});

test("any other declaration changing is not transform-only", () => {
  const moved = (rest: string, next: string) =>
    transformOnlyChange(
      `transform: translateX(1px); ${rest}`,
      `transform: translateX(2px); ${next}`,
    );
  expect(moved("z-index: 1", "z-index: 2")).toBe(false);
  expect(moved("opacity: 1", "opacity: 0.5")).toBe(false);
  expect(moved("", "position: fixed")).toBe(false);
  expect(moved("display: block", "")).toBe(false);
  expect(moved("transform-origin: 0 0", "transform-origin: 50% 50%")).toBe(false);
  expect(moved("will-change: auto", "will-change: transform")).toBe(false);
  expect(moved("overflow: hidden", "overflow: visible")).toBe(false);
  expect(moved("filter: none", "filter: blur(1px)")).toBe(false);
  expect(moved("border-radius: 4px", "border-radius: 8px")).toBe(false);
});

test("semicolons inside strings and parentheses don't split declarations", () => {
  const bg = 'background: url("a;b.png")';
  expect(
    transformOnlyChange(`${bg}; transform: translateX(1px)`, `${bg}; transform: translateX(2px)`),
  ).toBe(true);
  expect(
    transformOnlyChange(
      'background: url("a;b.png"); transform: translateX(1px)',
      'background: url("a;c.png"); transform: translateX(2px)',
    ),
  ).toBe(false);
});

test("the last of repeated transform declarations is the one compared", () => {
  expect(
    transformOnlyChange(
      "transform: none; transform: translateX(1px)",
      "transform: none; transform: translateX(2px)",
    ),
  ).toBe(true);
  expect(
    transformOnlyChange(
      "transform: translateX(1px); transform: none",
      "transform: translateX(1px); transform: translateX(2px)",
    ),
  ).toBe(false);
});

test("one value changing among tricky neighbours", () => {
  const change = (rest: string, from: string, to: string) =>
    transformOnlyChange(rest.replace("$", from), rest.replace("$", to));
  expect(change("transform-origin: 0 0; transform: $", "scale(1)", "scale(2)")).toBe(true);
  expect(change("transform: scale(1); transform-origin: $", "0 0", "1px 0")).toBe(false);
  expect(change('background: url("a;b"); transform: $; color: red', "x(1px)", "x(2px)")).toBe(true);
  expect(change("transform: $", "translateX(1px) !important", "translateX(2px) !important")).toBe(
    true,
  );
  expect(change("transform: $", "x(1px)", "none !important")).toBe(false);
  expect(change("transform: $", "x(1px)", " !important")).toBe(false);
  expect(change("scale: $", "1", "var(--s)")).toBe(false);
  expect(change("scale: $", "VAR(--s)", "2")).toBe(false);
  expect(change("rotate: $", "1deg /* a */", "2deg")).toBe(false);
  expect(change("rotate: $", "Revert-Layer", "2deg")).toBe(false);
  expect(change("TRANSLATE : $ ;", "1px", "2px")).toBe(true);
  expect(change("transform: none; transform: $", "x(1px)", "x(2px)")).toBe(true);
  expect(change("transform: $; transform: x(9px)", "none", "x(2px)")).toBe(true);
  expect(change("left: $; transform: x(1px)", "1px", "2px")).toBe(false);
  expect(change("left: 1px$; transform: x(1px)", "", " ")).toBe(true);
  expect(change("transform: x(1px)$", "", ";")).toBe(true);
  expect(change("transform: x(1px)$", "", "; left: 0")).toBe(false);
  expect(change("transform: rotate($deg)", "1", "1); left: (0")).toBe(false);
  expect(change("transform: x(1px); content: '$'", "a", "b")).toBe(false);
  expect(change("transform: x(1px$", "", "\\")).toBe(true);
});

/** `transformOnlyChange` as first written, parsing both texts in full: the reference. */
function referenceTransformOnly(before: string | null, after: string | null): boolean {
  const names = ["transform", "translate", "rotate", "scale"];
  const parse = (text: string) => {
    const rest: string[] = [];
    const transforms: Record<string, string> = {};
    const add = (declaration: string) => {
      const colon = declaration.indexOf(":");
      const name = (colon < 0 ? "" : declaration.slice(0, colon)).trim().toLowerCase();
      if (names.includes(name)) transforms[name] = declaration.slice(colon + 1).trim();
      else if (declaration.trim()) rest.push(declaration.trim());
    };
    let depth = 0;
    let quote = 0;
    let start = 0;
    for (let i = 0; i < text.length; i += 1) {
      const c = text.charCodeAt(i);
      if (c === 92) i += 1;
      else if (quote) {
        if (c === quote) quote = 0;
      } else if (c === 34 || c === 39) quote = c;
      else if (c === 40) depth += 1;
      else if (c === 41) depth = Math.max(0, depth - 1);
      else if (c === 59 && depth === 0) {
        add(text.slice(start, i));
        start = i + 1;
      }
    }
    add(text.slice(start));
    return { rest, transforms };
  };
  const surely = (value: string | undefined) => {
    if (value === undefined) return false;
    const bare = value
      .replace(/!\s*important\s*$/i, "")
      .trim()
      .toLowerCase();
    return (
      !["", "none", "initial", "inherit", "unset", "revert", "revert-layer"].includes(bare) &&
      !bare.includes("var(") &&
      !bare.includes("/*")
    );
  };
  if (before === after) return true;
  const a = parse(before ?? "");
  const b = parse(after ?? "");
  if (a.rest.length !== b.rest.length || a.rest.some((item, i) => item !== b.rest[i])) return false;
  return names.every((name) => {
    const from = a.transforms[name];
    const to = b.transforms[name];
    return from === to || (surely(from) && surely(to));
  });
}

test("matches the full parse over random edits", () => {
  let seed = 11;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
  const declarations = [
    "transform: translateX(1px)",
    "transform: none",
    " TRANSFORM : scale(2) ",
    "translate: 1px 2px",
    "rotate: var(--r)",
    "scale: 1 !important",
    "scale: 2!IMPORTANT",
    "transform: ! important",
    "transform-origin: 0 0",
    'background: url("a;b")',
    "content: 'x;y'",
    "color: red",
    "/* c */ transform: x(1)",
    "transform: /* x */ none",
    "left: 1px",
    "a\\;b: 1",
    "transform: rotate(1deg",
    "transform: a)",
    "transform:",
    ":",
    "",
    "scale: initial",
    "rotate: REVERT-layer",
    "transform: translateX( 1px)　",
    "translate: 1px\t",
  ];
  const alphabet = "0123456789;:()\"'\\ !  abcdefimnoprstxvTX-/*%,.".split("");
  const text = () => {
    const count = Math.floor(random() * 5);
    const parts: string[] = [];
    for (let i = 0; i < count; i += 1) parts.push(pick(declarations));
    return parts.join(pick([";", "; ", " ;", ";;"]));
  };
  const edit = (value: string) => {
    const at = Math.floor(random() * (value.length + 1));
    const roll = random();
    if (roll < 0.35) {
      // A digit for another: the edit script writing a transform makes.
      const digits = value.split("").flatMap((c, i) => (c >= "0" && c <= "9" ? [i] : []));
      if (digits.length) {
        const i = pick(digits);
        return value.slice(0, i) + pick("0123456789".split("")) + value.slice(i + 1);
      }
    }
    if (roll < 0.55) return value.slice(0, at) + pick(alphabet) + value.slice(at);
    if (roll < 0.75) return value.slice(0, at) + value.slice(at + 1 + Math.floor(random() * 3));
    if (roll < 0.9) return value.slice(0, at) + pick(alphabet) + value.slice(at + 1);
    return value.slice(0, at) + pick(declarations) + pick([";", ""]) + value.slice(at);
  };
  let differing = 0;
  for (let round = 0; round < 40000; round += 1) {
    const before = text();
    let after = edit(before);
    if (random() < 0.3) after = edit(after);
    const expected = referenceTransformOnly(before, after);
    if (transformOnlyChange(before, after) !== expected)
      throw new Error(`differs on ${JSON.stringify([before, after])}: expected ${expected}`);
    if (!expected) differing += 1;
  }
  // Both verdicts are well represented.
  expect(differing).toBeGreaterThan(5000);
  expect(differing).toBeLessThan(35000);
});

// ---------------------------------------------------------------------------------------------
// rankSurfaces
// ---------------------------------------------------------------------------------------------

type Style = Record<string, string>;

const DEFAULTS: Style = {
  position: "static",
  zIndex: "auto",
  opacity: "1",
  transform: "none",
  translate: "none",
  rotate: "none",
  scale: "none",
  filter: "none",
  backdropFilter: "none",
  clipPath: "none",
  maskImage: "none",
  mixBlendMode: "normal",
  isolation: "auto",
  willChange: "auto",
  contain: "none",
  containerType: "normal",
  display: "block",
};

class FakeElement {
  parentElement: FakeElement | null = null;
  readonly kids: FakeElement[] = [];
  order = 0;
  readonly ownerDocument: { documentElement: FakeElement };
  constructor(
    readonly style: Style,
    owner: { documentElement: FakeElement } | null,
  ) {
    this.ownerDocument = owner ?? { documentElement: this };
  }
  append(child: FakeElement): FakeElement {
    child.parentElement = this;
    this.kids.push(child);
    return child;
  }
  contains(other: FakeElement): boolean {
    for (let at: FakeElement | null = other; at; at = at.parentElement)
      if (at === this) return true;
    return false;
  }
  compareDocumentPosition(other: FakeElement): number {
    return other.order > this.order ? 4 : 2;
  }
}

const saved = {
  getComputedStyle: globalThis.getComputedStyle,
  Node: (globalThis as { Node?: unknown }).Node,
};
afterEach(() => Object.assign(globalThis, saved));

function install(): void {
  Object.assign(globalThis, {
    getComputedStyle: (element: FakeElement) => ({ ...DEFAULTS, ...element.style }),
    Node: { DOCUMENT_POSITION_FOLLOWING: 4 },
  });
}

function number(root: FakeElement): void {
  let next = 0;
  const visit = (element: FakeElement) => {
    element.order = next++;
    for (const kid of element.kids) visit(kid);
  };
  visit(root);
}

const surfaceStyle: Style = { position: "relative", isolation: "isolate" };

function ranked(surfaces: FakeElement[]): FakeElement[] {
  const ranks = rankSurfaces(surfaces as unknown as HTMLElement[]);
  return [...surfaces].sort(
    (a, b) =>
      (ranks.get(a as unknown as HTMLElement) ?? 0) - (ranks.get(b as unknown as HTMLElement) ?? 0),
  );
}

test("surfaces paint by their contexts' z-index under the nearest common context", () => {
  install();
  const html = new FakeElement({}, null);
  const doc = html.ownerDocument;
  const body = html.append(new FakeElement({}, doc));
  const high = body.append(new FakeElement({ position: "relative", zIndex: "2" }, doc));
  const low = body.append(new FakeElement({ position: "relative", zIndex: "1" }, doc));
  const deep = low.append(new FakeElement({ opacity: "0.5" }, doc));
  const deeper = deep.append(new FakeElement({ transform: "matrix(1, 0, 0, 1, 0, 0)" }, doc));
  const a = high.append(new FakeElement(surfaceStyle, doc));
  const b = deeper.append(new FakeElement(surfaceStyle, doc));
  number(html);
  // `a` is first in the document, but its context is above `b`'s.
  expect(ranked([a, b])).toEqual([b, a]);
});

test("with equal levels the later one in the document paints later", () => {
  install();
  const html = new FakeElement({}, null);
  const doc = html.ownerDocument;
  const wrap = html.append(new FakeElement({ isolation: "isolate" }, doc));
  const first = wrap.append(new FakeElement({ transform: "matrix(1, 0, 0, 1, 1, 0)" }, doc));
  const a = first.append(new FakeElement(surfaceStyle, doc));
  const b = wrap.append(new FakeElement(surfaceStyle, doc));
  number(html);
  expect(ranked([b, a])).toEqual([a, b]);
});

test("a surface inside another paints above it", () => {
  install();
  const html = new FakeElement({}, null);
  const doc = html.ownerDocument;
  const outer = html.append(new FakeElement({ ...surfaceStyle, zIndex: "5" }, doc));
  const inner = outer.append(new FakeElement({ ...surfaceStyle, zIndex: "-3" }, doc));
  number(html);
  expect(ranked([inner, outer])).toEqual([outer, inner]);
});

/** The ranking as it was first written (a Set of one chain per comparison). */
function referenceRanks(surfaces: FakeElement[]): FakeElement[] {
  const zOf = new Map<FakeElement, number>();
  // The context and z rules for the styles these trees use.
  const styleOf = (element: FakeElement) => ({ ...DEFAULTS, ...element.style });
  const zApplies = (element: FakeElement) =>
    styleOf(element).position !== "static" ||
    (element.parentElement !== null &&
      /^(inline-)?(flex|grid)$/.test(styleOf(element.parentElement).display ?? ""));
  const isContext = (element: FakeElement) => {
    const s = styleOf(element);
    return (
      element.parentElement === null ||
      s.position === "fixed" ||
      s.position === "sticky" ||
      (s.zIndex !== "auto" && zApplies(element)) ||
      parseFloat(s.opacity ?? "1") < 1 ||
      s.transform !== "none" ||
      s.isolation === "isolate"
    );
  };
  const z = (element: FakeElement) => {
    let value = zOf.get(element);
    if (value === undefined) {
      const s = styleOf(element);
      value = s.zIndex !== "auto" && zApplies(element) ? parseInt(s.zIndex ?? "0", 10) || 0 : 0;
      zOf.set(element, value);
    }
    return value;
  };
  const chains = new Map<FakeElement, FakeElement[]>();
  for (const surface of surfaces) {
    const chain = [surface];
    for (let node = surface.parentElement; node; node = node.parentElement) {
      if (isContext(node)) chain.push(node);
    }
    chains.set(surface, chain);
  }
  const compare = (a: FakeElement, b: FakeElement): number => {
    if (a === b) return 0;
    if (a.contains(b)) return -1;
    if (b.contains(a)) return 1;
    const ca = chains.get(a) ?? [a];
    const cb = chains.get(b) ?? [b];
    const inB = new Set(cb);
    let i = 0;
    while (i < ca.length && !inB.has(ca[i])) i += 1;
    const common = ca[i];
    const childA = ca[i - 1] ?? a;
    const childB = common ? (cb[cb.indexOf(common) - 1] ?? b) : (cb.at(-1) ?? b);
    const za = z(childA);
    const zb = z(childB);
    if (za !== zb) return za - zb;
    return childA.compareDocumentPosition(childB) & 4 ? -1 : 1;
  };
  return [...surfaces].sort(compare);
}

test("ranks match the reference ranking over random trees", () => {
  install();
  let seed = 7;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
  for (let round = 0; round < 300; round += 1) {
    const html = new FakeElement({}, null);
    const doc = html.ownerDocument;
    const nodes = [html];
    const surfaces: FakeElement[] = [];
    const count = 4 + Math.floor(random() * 30);
    for (let i = 0; i < count; i += 1) {
      const parent = pick(nodes);
      const surface = random() < 0.35;
      const style: Style = surface
        ? { ...surfaceStyle }
        : pick<Style>([
            {},
            {},
            { position: "relative" },
            { position: "relative", zIndex: String(Math.floor(random() * 5) - 2) },
            { opacity: "0.5" },
            { transform: "matrix(1, 0, 0, 1, 0, 0)" },
            { isolation: "isolate" },
          ]);
      if (surface && random() < 0.4) style.zIndex = String(Math.floor(random() * 5) - 2);
      const element = parent.append(new FakeElement(style, doc));
      nodes.push(element);
      if (surface) surfaces.push(element);
    }
    number(html);
    if (surfaces.length < 2) continue;
    expect(ranked(surfaces)).toEqual(referenceRanks(surfaces));
  }
});
