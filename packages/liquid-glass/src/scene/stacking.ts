/**
 * Ranks glass surfaces in the order the browser paints them, so each surface sees exactly the
 * surfaces painted below it.
 *
 * Two surfaces are compared inside their nearest common stacking context: whichever of the
 * contexts that contain them (directly under the common one) has the higher z-index paints
 * later, and on a tie the later one in the document does. Every surface is a stacking context
 * itself (`isolation: isolate`), and a stacking context without a z-index paints at level 0, so
 * this matches CSS painting order for everything a surface can be inside. A surface nested in
 * another paints above it.
 */

interface Info {
  readonly context: boolean;
  readonly z: number;
}

const zApplies = (style: CSSStyleDeclaration, parent: CSSStyleDeclaration | null): boolean =>
  style.position !== "static" ||
  (parent !== null && /^(inline-)?(flex|grid)$/.test(parent.display));

function createsContext(
  element: Element,
  style: CSSStyleDeclaration,
  parent: CSSStyleDeclaration | null,
): boolean {
  if (element === element.ownerDocument.documentElement) return true;
  if (style.position === "fixed" || style.position === "sticky") return true;
  if (style.zIndex !== "auto" && zApplies(style, parent)) return true;
  if (parseFloat(style.opacity) < 1) return true;
  if (
    style.transform !== "none" ||
    style.translate !== "none" ||
    style.rotate !== "none" ||
    style.scale !== "none"
  )
    return true;
  if (style.filter !== "none" || (style.backdropFilter ?? "none") !== "none") return true;
  if (style.clipPath !== "none" || (style.maskImage ?? "none") !== "none") return true;
  if (style.mixBlendMode !== "normal" || style.isolation === "isolate") return true;
  if (/\b(transform|opacity|filter|translate|rotate|scale)\b/.test(style.willChange)) return true;
  if (/\b(layout|paint|strict|content)\b/.test(style.contain)) return true;
  if (style.containerType === "size" || style.containerType === "inline-size") return true;
  return false;
}

export function rankSurfaces(surfaces: readonly HTMLElement[]): Map<HTMLElement, number> {
  const infos = new Map<Element, Info>();
  const styles = new Map<Element, CSSStyleDeclaration>();
  const styleOf = (element: Element) => {
    let style = styles.get(element);
    if (!style) {
      style = getComputedStyle(element);
      styles.set(element, style);
    }
    return style;
  };
  const infoOf = (element: Element): Info => {
    let info = infos.get(element);
    if (!info) {
      const style = styleOf(element);
      const parent = element.parentElement ? styleOf(element.parentElement) : null;
      const z =
        style.zIndex !== "auto" && zApplies(style, parent) ? parseInt(style.zIndex, 10) || 0 : 0;
      info = { context: createsContext(element, style, parent), z };
      infos.set(element, info);
    }
    return info;
  };
  // Each surface's stacking contexts, from itself up to the root.
  const chains = new Map<HTMLElement, Element[]>();
  for (const surface of surfaces) {
    const chain: Element[] = [surface];
    for (let node = surface.parentElement; node; node = node.parentElement)
      if (infoOf(node).context) chain.push(node);
    chains.set(surface, chain);
  }

  const compare = (a: HTMLElement, b: HTMLElement): number => {
    if (a === b) return 0;
    if (a.contains(b)) return -1;
    if (b.contains(a)) return 1;
    const ca = chains.get(a) ?? [a];
    const cb = chains.get(b) ?? [b];
    // The contexts both are in are the same run at the root end of both chains.
    let i = ca.length - 1;
    let j = cb.length - 1;
    while (i > 0 && j > 0 && ca[i] === cb[j]) {
      i -= 1;
      j -= 1;
    }
    const childA = ca[i] ?? a;
    const childB = cb[j] ?? b;
    const za = infoOf(childA).z;
    const zb = infoOf(childB).z;
    if (za !== zb) return za - zb;
    return childA.compareDocumentPosition(childB) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
  };

  const sorted = [...surfaces].sort(compare);
  return new Map(sorted.map((surface, index) => [surface, index + 1]));
}

const TRANSFORMS = ["transform", "translate", "rotate", "scale"] as const;
type TransformName = (typeof TRANSFORMS)[number];
const isTransform = (name: string): name is TransformName =>
  (TRANSFORMS as readonly string[]).includes(name);

interface InlineStyle {
  /** Every declaration but the transforms, as written, in order. */
  readonly rest: string[];
  /** The last value given for each transform property. */
  readonly transforms: Partial<Record<TransformName, string>>;
}

/** Split an inline `style` attribute into declarations, minding quotes and parentheses. */
function parseInline(text: string): InlineStyle {
  const style: InlineStyle = { rest: [], transforms: {} };
  const add = (declaration: string) => {
    const colon = declaration.indexOf(":");
    const name = (colon < 0 ? "" : declaration.slice(0, colon)).trim().toLowerCase();
    if (isTransform(name)) style.transforms[name] = declaration.slice(colon + 1).trim();
    else if (declaration.trim()) style.rest.push(declaration.trim());
  };
  let depth = 0;
  let quote = 0;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    if (c === 92 /* \ */) i += 1;
    else if (quote) {
      if (c === quote) quote = 0;
    } else if (c === 34 /* " */ || c === 39 /* ' */) quote = c;
    else if (c === 40 /* ( */) depth += 1;
    else if (c === 41 /* ) */) depth = Math.max(0, depth - 1);
    else if (c === 59 /* ; */ && depth === 0) {
      add(text.slice(start, i));
      start = i + 1;
    }
  }
  add(text.slice(start));
  return style;
}

/**
 * A transform value that makes a stacking context whatever it computes to. A keyword, `var()`
 * or a comment might compute to `none`, so those don't count.
 */
function surelyTransformed(value: string | undefined): boolean {
  if (value === undefined) return false;
  const bare = value
    .replace(/!\s*important\s*$/i, "")
    .trim()
    .toLowerCase();
  return (
    bare !== "" &&
    bare !== "none" &&
    bare !== "initial" &&
    bare !== "inherit" &&
    bare !== "unset" &&
    bare !== "revert" &&
    bare !== "revert-layer" &&
    !bare.includes("var(") &&
    !bare.includes("/*")
  );
}

/**
 * Whether an inline `style` changed from `before` to `after` in transform values alone
 * (`transform`, `translate`, `rotate`, `scale`), with every changed one set before and after,
 * so the element was and still is a stacking context and nothing else about it changed: its
 * painting order, its box, its overflow and its own paint are as they were. Script moving glass
 * (a wrapper's transform written every frame) changes nothing else.
 */
export function transformOnlyChange(before: string | null, after: string | null): boolean {
  if (before === after) return true;
  const a = parseInline(before ?? "");
  const b = parseInline(after ?? "");
  if (a.rest.length !== b.rest.length) return false;
  for (let i = 0; i < a.rest.length; i += 1) if (a.rest[i] !== b.rest[i]) return false;
  for (const name of TRANSFORMS) {
    const from = a.transforms[name];
    const to = b.transforms[name];
    if (from !== to && !(surelyTransformed(from) && surelyTransformed(to))) return false;
  }
  return true;
}
