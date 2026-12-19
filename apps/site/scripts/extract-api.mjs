// Generates src/demos/api.generated.ts from the library's own prop interfaces, so the docs'
// API tables can't drift from the types. Rerun with `bun run api` after changing a prop.
//
// The repo's TypeScript (7, native) has no JS compiler API, so this reads the interfaces
// straight from source. It understands what the library writes: JSDoc'd members,
// `extends Local`, `extends Pick<Local, ...>` and `extends Omit<Local, ...>`. Bases from React
// (`ComponentPropsWithRef<...>`) are DOM props and are left out on purpose.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const reactDir = path.resolve(here, "../../../packages/liquid-glass/src/react");
const outFile = path.resolve(here, "../src/demos/api.generated.ts");

// Docs page -> [component, interface, optional prop subset in display order].
const PAGES = {
  overview: [["GlassScene", "GlassSceneProps"]],
  surface: [["GlassSurface", "GlassSurfaceOwnProps"]],
  materials: [
    ["GlassScene", "GlassSceneProps", ["material", "tintAmount", "adaptive", "appearance"]],
  ],
  morph: [["GlassMorph", "GlassMorphProps"]],
  "page-control": [["GlassPageControl", "GlassPageControlProps"]],
  popover: [
    ["GlassPopover", "GlassDialogProps"],
    ["GlassPopoverPopup", "GlassPopoverPopupProps"],
  ],
  "action-sheet": [
    ["GlassActionSheet", "GlassDialogProps"],
    ["GlassActionSheetPopup", "GlassActionSheetPopupProps"],
    ["GlassActionSheetAction", "GlassActionSheetActionProps"],
  ],
  button: [["GlassButton", "GlassButtonProps"]],
  switch: [["GlassSwitch", "GlassSwitchProps"]],
  slider: [["GlassSlider", "GlassSliderProps"]],
  segmented: [
    ["GlassSegmented", "GlassSegmentedProps"],
    ["GlassSegmentedItem", "GlassSegmentedItemProps"],
  ],
  toolbar: [
    ["GlassToolbar", "GlassToolbarProps"],
    ["GlassToolbarSpacer", "GlassToolbarSpacerProps"],
  ],
  "tab-bar": [
    ["GlassTabBar", "GlassTabBarProps"],
    ["GlassTab", "GlassTabProps"],
  ],
  menu: [
    ["GlassMenu", "GlassMenuProps"],
    ["GlassMenuPopup", "GlassMenuPopupProps"],
    ["GlassMenuItem", "GlassMenuItemProps"],
    ["GlassMenuSubmenu", "GlassMenuSubmenuProps"],
    ["GlassContextMenuTrigger", "GlassContextMenuTriggerProps"],
  ],
  select: [
    ["GlassSelect", "GlassSelectProps"],
    [
      "GlassSelectTrigger",
      "GlassSelectTriggerProps",
      ["placeholder", "size", "invalid", "icon", "material", "tint", "appearance", "disabled"],
    ],
    ["GlassSelectPopup", "GlassSelectPopupProps"],
    ["GlassSelectOption", "GlassSelectOptionProps"],
  ],
  dialog: [
    ["GlassDialog", "GlassDialogProps"],
    ["GlassDialogPopup", "GlassDialogPopupProps"],
    ["GlassDialogActions", "GlassDialogActionsProps"],
    ["GlassDialogAction", "GlassDialogActionProps"],
  ],
  callout: [["GlassCallout", "GlassCalloutProps"]],
  search: [["GlassSearchField", "GlassSearchFieldProps"]],
  composer: [["GlassComposer", "GlassComposerProps"]],
};

const SKIP = new Set(["ref", "children", "className", "render", "style"]);

// Descriptions for props the source leaves undocumented. Source JSDoc always wins.
const FALLBACK = {
  material: '"regular" frosts and adapts; "clear" keeps only the refracting rim.',
  tint: "CSS color laid over the glass; its alpha is the strength.",
  value: "The controlled value.",
  defaultValue: "The starting value when uncontrolled.",
  onValueChange: "Called with the new value.",
  disabled: "Ignores input and dims the control.",
  bleed: "How far the glass may draw outside the element, px.",
  labelsInGlass: "Draw text and icons in the glass, so lenses magnify them.",
  appearance: "Light or dark glass whatever the scene's appearance.",
  label: "Accessible label for the field.",
  placeholder: "Text shown while the field is empty.",
  expandable: "Starts folded into a round button and opens on focus.",
  onSend: "Called with the message when it's sent.",
  sendLabel: "Accessible label for the send button.",
  icon: "The tab's icon.",
  checked: "The controlled state.",
  defaultChecked: "The starting state when uncontrolled.",
  onCheckedChange: "Called with the new state.",
  min: "The lowest value.",
  max: "The highest value.",
  radius: '"capsule", one radius or four.',
  orientation: "Lays the tools out in a row or a column.",
};

// Where a shared prop name means something else on one component.
const FALLBACK_BY_COMPONENT = {
  GlassSegmentedItem: { value: "Identifies the item; the bar's `value` selects it." },
  GlassTab: { value: "Identifies the tab; the bar's `value` selects it." },
};

const clean = (text) => text.replace(/\s+/g, " ").trim();

function docText(raw) {
  return clean(
    raw
      .replace(/^\/\*\*/, "")
      .replace(/\*\/$/, "")
      .split("\n")
      .map((line) => line.replace(/^\s*\*\s?/, ""))
      .join(" "),
  );
}

const LITERAL = /^(?:"[^"]*"|-?\d[\d.]*|true|false|null|undefined)$/;

// "Default: 0: like iOS, the panel opens over its button" is a value plus an explanation:
// keep the value as the default and move the explanation into the description.
function refineDefault({ text, def }) {
  const m = def && /^(\S+?):\s+(.+)$/.exec(def);
  if (!m || !LITERAL.test(m[1])) return { text, def };
  return { text: clean(`${text} ${m[2][0].toUpperCase()}${m[2].slice(1)}.`), def: m[1] };
}

function splitDefault(doc) {
  return refineDefault(splitDefaultRaw(doc));
}

function splitDefaultRaw(doc) {
  const tag = /@default\s+(.+)$/.exec(doc);
  if (tag) return { text: clean(doc.slice(0, tag.index)), def: tag[1].trim() };
  const match = /(?:^|\s)Default:\s*(.+?)\.(?=\s|$)/.exec(doc);
  if (!match) {
    // "… 0 (the default): none." names the default inline.
    const inline = /(?:^|\s)(\S+) \(the default\)[^.]*\./.exec(doc);
    if (!inline) return { text: doc, def: null };
    return { text: clean(doc.replace(inline[0], "")), def: inline[1] };
  }
  const text = clean(doc.slice(0, match.index) + doc.slice(match.index + match[0].length));
  return { text, def: match[1].trim() };
}

// Index of the brace that closes the one at `open`.
function matching(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) return i;
  }
  throw new Error("unbalanced braces");
}

function splitTopLevel(text, sep) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if ("<({[".includes(c)) depth++;
    else if (">)}]".includes(c) && text[i - 1] !== "=") depth--;
    else if (c === sep && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((p) => p.trim()).filter(Boolean);
}

function parseBases(clause) {
  if (!clause) return [];
  return splitTopLevel(clause, ",").map((base) => {
    const wrapped = /^(Pick|Omit)<([\s\S]+)>$/.exec(base);
    if (!wrapped) return { name: base, mode: "all", keys: [] };
    const [target, keys = ""] = splitTopLevel(wrapped[2], ",");
    return {
      name: target,
      mode: wrapped[1].toLowerCase(),
      keys: [...keys.matchAll(/"([^"]+)"/g)].map((m) => m[1]),
    };
  });
}

function parseMembers(body) {
  const members = [];
  let i = 0;
  let pendingDoc = "";
  while (i < body.length) {
    const rest = body.slice(i);
    const ws = /^\s+/.exec(rest);
    if (ws) {
      i += ws[0].length;
      continue;
    }
    if (rest.startsWith("/**")) {
      const end = rest.indexOf("*/") + 2;
      pendingDoc = docText(rest.slice(0, end));
      i += end;
      continue;
    }
    if (rest.startsWith("//")) {
      i += rest.indexOf("\n") + 1 || rest.length;
      continue;
    }
    const head = /^(?:readonly\s+)?(\w+)(\?)?:\s*/.exec(rest);
    if (!head) throw new Error(`cannot parse member near: ${rest.slice(0, 60)}`);
    let j = head[0].length;
    let depth = 0;
    while (j < rest.length) {
      const c = rest[j];
      if ("<({[".includes(c)) depth++;
      else if (">)}]".includes(c) && rest[j - 1] !== "=") depth--;
      else if ((c === ";" || c === "\n") && depth === 0) break;
      j++;
    }
    members.push({
      name: head[1],
      optional: head[2] === "?",
      type: clean(rest.slice(head[0].length, j)),
      doc: pendingDoc,
    });
    pendingDoc = "";
    i += j + 1;
  }
  return members;
}

// Aliases made only of literals and primitives (`MaterialKind = "regular" | "clear"`) are
// inlined, so a reader sees the values instead of a name they'd have to look up.
const PRIMITIVE =
  /^(?:"[^"]*"|\d+|string|number|boolean|null)(?:\s*\|\s*(?:"[^"]*"|\d+|string|number|boolean|null))*$/;
const aliases = new Map();
(function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scan(full);
    else if (/\.tsx?$/.test(entry.name)) {
      const src = fs.readFileSync(full, "utf8");
      for (const m of src.matchAll(/^(?:export )?type (\w+) = ([^;\n]+);/gm)) {
        if (PRIMITIVE.test(m[2].trim())) aliases.set(m[1], m[2].trim());
      }
    }
  }
})(path.dirname(reactDir));

function inlineAliases(type) {
  return type.replace(/\b[A-Z]\w*\b/g, (name) => aliases.get(name) ?? name);
}

const interfaces = new Map();
for (const file of fs.readdirSync(reactDir).filter((f) => f.endsWith(".tsx"))) {
  const src = fs.readFileSync(path.join(reactDir, file), "utf8");
  const re = /^(?:export )?interface (\w+)(?:<[^>]*>)?(?:\s+extends\s+([\s\S]*?))?\s*\{/gm;
  for (const match of src.matchAll(re)) {
    const open = match.index + match[0].length - 1;
    const close = matching(src, open);
    interfaces.set(match[1], {
      bases: parseBases(match[2] && clean(match[2])),
      members: parseMembers(src.slice(open + 1, close)),
    });
  }
}

// Own members first, then inherited ones; a member declared closer wins.
function resolve(name, seen = new Set()) {
  const iface = interfaces.get(name);
  if (!iface || seen.has(name)) return [];
  seen.add(name);
  const byName = new Map(iface.members.map((m) => [m.name, m]));
  for (const base of iface.bases) {
    for (const member of resolve(base.name, seen)) {
      if (byName.has(member.name)) continue;
      if (base.mode === "pick" && !base.keys.includes(member.name)) continue;
      if (base.mode === "omit" && base.keys.includes(member.name)) continue;
      byName.set(member.name, member);
    }
  }
  return [...byName.values()];
}

const out = {};
for (const [page, tables] of Object.entries(PAGES)) {
  out[page] = tables.map(([component, iface, pick]) => {
    if (!interfaces.has(iface)) throw new Error(`missing interface ${iface}`);
    let props = resolve(iface).filter((m) => !SKIP.has(m.name));
    if (pick) props = pick.map((key) => props.find((m) => m.name === key)).filter(Boolean);
    return {
      component,
      props: props.map((m) => {
        const { text, def } = splitDefault(m.doc);
        return {
          name: m.name,
          type: inlineAliases(m.type),
          default: def,
          required: !m.optional,
          description: text || FALLBACK_BY_COMPONENT[component]?.[m.name] || FALLBACK[m.name] || "",
        };
      }),
    };
  });
}

const header = `// Generated by scripts/extract-api.mjs from @moerat/liquid-glass's prop types. Do not edit.
import type { ComponentId } from "../site";

export interface ApiProp {
  readonly name: string;
  readonly type: string;
  readonly default: string | null;
  readonly required: boolean;
  readonly description: string;
}

export interface ApiTable {
  readonly component: string;
  readonly props: readonly ApiProp[];
}

`;
fs.writeFileSync(
  outFile,
  `${header}export const API: Readonly<Record<ComponentId, readonly ApiTable[]>> = ${JSON.stringify(out, null, 2)};\n`,
);
const counts = Object.entries(out).map(
  ([k, v]) => `${k}:${v.map((t) => t.props.length).join("+")}`,
);
console.log(`wrote ${path.relative(process.cwd(), outFile)} (${counts.join(" ")})`);
