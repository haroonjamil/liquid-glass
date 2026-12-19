import type { ComponentId } from "../site";

export interface ComponentDoc {
  readonly importLine: string;
  readonly noteTitle: string;
  readonly noteParagraphs: readonly string[];
  readonly exampleFile: string;
  readonly exampleCode: string;
}

export const COMPONENT_DOCS: Readonly<Record<ComponentId, ComponentDoc>> = {
  overview: {
    importLine:
      'import { GlassScene, GlassSurface, GlassSwitch } from "@moerat/liquid-glass/react";',
    noteTitle: "Architecture",
    noteParagraphs: [
      "The page captures its own DOM into a display list, and a worker repaints every glass surface over it in WebGL2. There is no `backdrop-filter` and no SVG filter, so the pixels match across Chromium, WebKit and Gecko.",
      "Everything you read or click remains real DOM. Wrap your root or a section in `GlassScene`, then call `preloadGlassEngine()` on link hover so the worker is warm before the first glass mounts.",
    ],
    exampleFile: "App.tsx",
    exampleCode: `import { GlassScene, preloadGlassEngine } from "@moerat/liquid-glass/react";

// Optional: warm the WebGL2 worker before navigating to a glass view
preloadGlassEngine();

export function Root({ children }: { children: React.ReactNode }) {
  return <GlassScene adaptive>{children}</GlassScene>;
}`,
  },
  surface: {
    importLine: 'import { GlassSurface } from "@moerat/liquid-glass/react";',
    noteTitle: "Geometry & motion",
    noteParagraphs: [
      'Pass `radius` as a number, four-corner tuple, or `"capsule"`. Continuous corners (`smoothing={1}`) match Apple\'s squircle curve; set `smoothing={0}` for standard circular arcs.',
      "Transform-only style updates such as `transform: translate(x, y)` skip full DOM re-capture, so dragging or animating a `GlassSurface` stays fast at 120 Hz.",
    ],
    exampleFile: "Card.tsx",
    exampleCode: `<GlassSurface
  radius={28}
  smoothing={1}
  floating
  style={{ width: 240, padding: 16 }}
>
  {children}
</GlassSurface>`,
  },
  materials: {
    importLine: 'import { GlassScene, GlassSurface } from "@moerat/liquid-glass/react";',
    noteTitle: "Adaptive tone",
    noteParagraphs: [
      '`material="regular"` adds frosted diffusion and adaptive tinting for panels and controls. `material="clear"` keeps the refraction rim while leaving media behind it sharp.',
      'Tune regular glass strength across the scene with `tintAmount` (`"clear"`, `"default"`, `"tinted"`, or `0` to `1`). When `adaptive` is enabled, surfaces automatically flip label contrast over bright or dark backdrops.',
    ],
    exampleFile: "styles.css",
    exampleCode: `/* Override adaptive label colors anywhere above a GlassScene */
:root {
  --lg-label-light: #111111;
  --lg-label-dark: #f5f5f4;
}`,
  },
  morph: {
    importLine: 'import { GlassMorph, GlassButton } from "@moerat/liquid-glass/react";',
    noteTitle: "Splitting and merging",
    noteParagraphs: [
      "Use one glass control per child. The first stays available when collapsed, and the group reserves its expanded space so surrounding content stays still.",
      "Set `gap` above `spacing` for separate pieces at rest. Reverse the transition at any point by changing `expanded`.",
    ],
    exampleFile: "Tools.tsx",
    exampleCode: `<GlassMorph expanded={open} gap={18} spacing={12}>
  <GlassButton onClick={() => setOpen(!open)}>Edit</GlassButton>
  <GlassButton onClick={undo}>Undo</GlassButton>
</GlassMorph>`,
  },
  "page-control": {
    importLine: 'import { GlassPageControl } from "@moerat/liquid-glass/react";',
    noteTitle: "Paging",
    noteParagraphs: [
      "The index starts at zero. Use `value` to synchronize a gallery and its dots. Home, End and the arrow keys move the selection. Smaller dots indicate more pages beyond the visible window.",
    ],
    exampleFile: "Pages.tsx",
    exampleCode: `<GlassPageControl count={photos.length} value={index}
  onValueChange={setIndex} hidesForSinglePage aria-label="Photos" />`,
  },
  popover: {
    importLine:
      'import { GlassPopover, GlassPopoverTrigger, GlassPopoverPopup, GlassSwitch } from "@moerat/liquid-glass/react";',
    noteTitle: "Anchoring",
    noteParagraphs: [
      "Use `side` and `align` to position the panel. It flips when the preferred side runs out of space. Set `replaceTrigger` to open over the button without an arrow.",
      "Give the popup an accessible name with `aria-label` or `GlassPopoverTitle`. Escape and outside clicks dismiss it.",
    ],
    exampleFile: "Preferences.tsx",
    exampleCode: `<GlassPopover open={open} onOpenChange={setOpen}>
  <GlassPopoverTrigger>Settings</GlassPopoverTrigger>
  <GlassPopoverPopup side="bottom" align="end" aria-label="Settings">
    <GlassSwitch aria-label="Automatic updates" />
  </GlassPopoverPopup>
</GlassPopover>`,
  },
  "action-sheet": {
    importLine:
      'import { GlassActionSheet, GlassActionSheetTrigger, GlassActionSheetPopup, GlassActionSheetTitle, GlassActionSheetAction } from "@moerat/liquid-glass/react";',
    noteTitle: "Actions and cancellation",
    noteParagraphs: [
      "Use a title or an accessible label. Each action closes the sheet unless its handler prevents the default or you set `closeOnClick={false}`. Place the cancel action last.",
      "The sheet covers the viewport by default. Use `contained` for a positioned scene like this preview.",
    ],
    exampleFile: "Draft.tsx",
    exampleCode: `<GlassActionSheetAction variant="destructive" onClick={deleteDraft}>
  Delete Draft
</GlassActionSheetAction>`,
  },
  button: {
    importLine: 'import { GlassButton } from "@moerat/liquid-glass/react";',
    noteTitle: "Press & styling",
    noteParagraphs: [
      "`GlassButton` renders a native `<button>` with pointer-driven highlight, spring press feedback, and keyboard focus styling. Enable `specular` for a highlight that follows the pointer.",
      "Pick a color and select Strong for a deeper tint. The generated `tint` value includes the opacity. Customize height, padding, and corner radius with CSS custom properties (`--lg-button-height`, `--lg-button-padding`, `--lg-button-radius`) without breaking glass alignment.",
    ],
    exampleFile: "styles.css",
    exampleCode: `.toolbar-btn {
  --lg-button-height: 32px;
  --lg-button-padding: 14px;
  --lg-button-radius: 999px;
}`,
  },
  switch: {
    importLine: 'import { GlassSwitch } from "@moerat/liquid-glass/react";',
    noteTitle: "Lens lift & tint",
    noteParagraphs: [
      "Holding or dragging the thumb lifts it into a refractive lens that magnifies the track beneath it before springing back on release.",
      "Pass `tint` for a custom active track color, or override `--lg-switch-off` and `--lg-switch-on` in CSS. Supports both controlled (`checked`, `onCheckedChange`) and uncontrolled (`defaultChecked`) modes.",
    ],
    exampleFile: "SettingsRow.tsx",
    exampleCode: `const [enabled, setEnabled] = useState(true);

<GlassSwitch
  checked={enabled}
  onCheckedChange={setEnabled}
  tint="#0088ff"
  aria-label="Enable refraction"
/>`,
  },
  slider: {
    importLine: 'import { GlassSlider } from "@moerat/liquid-glass/react";',
    noteTitle: "Steps & velocity",
    noteParagraphs: [
      "Dragging lifts the thumb into an elongated lens with velocity-driven squash, stretch, and elastic overscroll at both ends of the track.",
      "Use `step={0}` for continuous dragging or a numeric step with `ticks` to render detents. Style the track and fill with `--lg-slider-track` and `--lg-slider-fill`.",
    ],
    exampleFile: "VolumeSlider.tsx",
    exampleCode: `const [level, setLevel] = useState(40);

<GlassSlider
  value={level}
  onValueChange={setLevel}
  step={10}
  ticks
  aria-label="Volume"
/>`,
  },
  segmented: {
    importLine: 'import { GlassSegmented, GlassSegmentedItem } from "@moerat/liquid-glass/react";',
    noteTitle: "Radio & tabs",
    noteParagraphs: [
      'Set `kind="radio"` for a choice control or `kind="tabs"` for view switching. Dragging across items stretches the active glass pill into a moving lens.',
      "Arrow keys, `Home`, and `End` move selection automatically while preserving accessible roles and `aria-checked` or `aria-selected` state.",
    ],
    exampleFile: "PeriodPicker.tsx",
    exampleCode: `const [period, setPeriod] = useState("week");

<GlassSegmented kind="radio" value={period} onValueChange={setPeriod} aria-label="Period">
  <GlassSegmentedItem value="day">Day</GlassSegmentedItem>
  <GlassSegmentedItem value="week">Week</GlassSegmentedItem>
  <GlassSegmentedItem value="month">Month</GlassSegmentedItem>
</GlassSegmented>`,
  },
  toolbar: {
    importLine:
      'import { GlassToolbar, GlassToolbarButton, GlassToolbarSpacer } from "@moerat/liquid-glass/react";',
    noteTitle: "Spacers & layout",
    noteParagraphs: [
      "Buttons inside `GlassToolbar` merge into a single glass pill. Inserting a `GlassToolbarSpacer` splits adjacent groups into separate refractive islands that move together.",
      'Switch `orientation="vertical"` for floating side tool palettes, and use `sizing="fixed"` when you want a tight split instead of pushing groups to opposite ends.',
    ],
    exampleFile: "EditorBar.tsx",
    exampleCode: `<GlassToolbar orientation="horizontal" style={{ width: 320 }}>
  <GlassToolbarButton aria-label="Back">{back}</GlassToolbarButton>
  <GlassToolbarButton aria-label="Forward">{forward}</GlassToolbarButton>
  <GlassToolbarSpacer sizing="flexible" />
  <GlassToolbarButton aria-label="Share">{share}</GlassToolbarButton>
</GlassToolbar>`,
  },
  "tab-bar": {
    importLine: 'import { GlassTabBar, GlassTab } from "@moerat/liquid-glass/react";',
    noteTitle: "Floating dock",
    noteParagraphs: [
      "`GlassTabBar` sizes each tab automatically and stretches at its edges when you drag past the first or last item.",
      "Set `minimizeOnScroll` to collapse on downward scroll and expand on upward scroll. Pass a `scrollTarget` for a nested scroller. The selected tab expands the compact bar on activation. Use `minimized` and `onMinimizedChange` for controlled state.",
      "Customize icon size and active accent color through `--lg-tab-icon-size`, `--lg-tab-width`, and `--lg-tab-selected-color`.",
    ],
    exampleFile: "styles.css",
    exampleCode: `.app-tabbar {
  --lg-tab-width: 96px;
  --lg-tab-icon-size: 24px;
  --lg-tab-selected-color: #0088ff;
}`,
  },
  menu: {
    importLine:
      'import { GlassMenu, GlassMenuTrigger, GlassMenuPopup, GlassMenuItem, GlassMenuHeading, GlassMenuSeparator } from "@moerat/liquid-glass/react";',
    noteTitle: "Actions and submenus",
    noteParagraphs: [
      'Open the ellipsis and choose Sort By to expand a second surface over the first. Set `presentation="side"` on `GlassMenuSubmenu` to open beside the row. Group related commands with `GlassMenuActions`. The demo records your choice without changing your files or clipboard.',
      "Use the arrow keys or type an item’s name. Enter or Space selects it, and Escape goes back one level. A context menu also opens with a long press or Shift+F10. Set `closeOnSelect={false}` to keep a menu open after a choice.",
    ],
    exampleFile: "ContextArea.tsx",
    exampleCode: `<GlassContextMenu>
  <GlassContextMenuTrigger>{canvas}</GlassContextMenuTrigger>
  <GlassMenuPopup>
    <GlassMenuHeading>Actions</GlassMenuHeading>
    <GlassMenuItem onSelect={duplicate}>Duplicate</GlassMenuItem>
    <GlassMenuSeparator />
    <GlassMenuItem destructive onSelect={remove}>Delete</GlassMenuItem>
  </GlassMenuPopup>
</GlassContextMenu>`,
  },
  select: {
    importLine:
      'import { GlassSelect, GlassSelectTrigger, GlassSelectPopup, GlassSelectOption, GlassSelectGroup, GlassSelectLabel, GlassSelectSeparator } from "@moerat/liquid-glass/react";',
    noteTitle: "Options, icons & states",
    noteParagraphs: [
      "`GlassSelect` pairs a combobox trigger with a floating glass listbox. By default (`alignItemWithTrigger={true}`), the panel opens with the chosen option aligned over the trigger and morphs the trigger into the panel; set `alignItemWithTrigger={false}` to open cleanly beside the trigger.",
      'Options support leading `icon`s (mirrored in the trigger when chosen), secondary `description` lines, `disabled` rows, groups with labels and separators, and scrollable long lists with edge cues. Pass `invalid` (or `aria-invalid`), `disabled`, `required`, `size="sm"`, or `name` for forms.',
    ],
    exampleFile: "FruitPicker.tsx",
    exampleCode: `<GlassSelect placeholder="Select a fruit" value={fruit} onValueChange={setFruit} name="fruit" required>
  <GlassSelectTrigger aria-label="Fruit" size="default" />
  <GlassSelectPopup alignItemWithTrigger>
    <GlassSelectGroup>
      <GlassSelectLabel>Fruits</GlassSelectLabel>
      <GlassSelectOption value="apple" icon={appleIcon}>Apple</GlassSelectOption>
      <GlassSelectOption value="banana" icon={bananaIcon}>Banana</GlassSelectOption>
      <GlassSelectOption value="blueberry" disabled>Blueberry</GlassSelectOption>
    </GlassSelectGroup>
    <GlassSelectSeparator />
    <GlassSelectGroup>
      <GlassSelectLabel>Vegetables</GlassSelectLabel>
      <GlassSelectOption value="carrot" icon={carrotIcon}>Carrot</GlassSelectOption>
    </GlassSelectGroup>
  </GlassSelectPopup>
</GlassSelect>`,
  },
  dialog: {
    importLine:
      'import { GlassDialog, GlassDialogTrigger, GlassDialogPopup, GlassDialogTitle, GlassDialogDescription, GlassDialogActions, GlassDialogAction, GlassDialogClose } from "@moerat/liquid-glass/react";',
    noteTitle: "Modal glass & motion",
    noteParagraphs: [
      "`GlassDialog` renders a floating Liquid Glass alert with continuous corners concentric with its bottom pill buttons. Both the WebGL glass surface and the DOM content animate on the same spring clock, so opening, closing and mid-flight reversals stay locked with zero frame drift.",
      "Title and description automatically wire `aria-labelledby` and `aria-describedby`. Focus enters the dialog on open, wraps on `Tab` and `Shift+Tab`, returns to the trigger on close, and closes on `Escape` or a backdrop click unless `dismissible={false}`.",
    ],
    exampleFile: "DraftAlert.tsx",
    exampleCode: `<GlassDialog role="alertdialog">
  <GlassDialogTrigger>Show alert</GlassDialogTrigger>
  <GlassDialogPopup>
    <GlassDialogTitle>Save this message as a draft?</GlassDialogTitle>
    <GlassDialogDescription>
      This message has not been sent and contains unsaved changes. You can save it as a draft to
      work on later.
    </GlassDialogDescription>
    <GlassDialogActions>
      <GlassDialogClose>Cancel</GlassDialogClose>
      <GlassDialogAction variant="primary" onClick={saveDraft}>
        OK
      </GlassDialogAction>
    </GlassDialogActions>
  </GlassDialogPopup>
</GlassDialog>`,
  },
  callout: {
    importLine: 'import { GlassButton, GlassCallout } from "@moerat/liquid-glass/react";',
    noteTitle: "Anchor tracking",
    noteParagraphs: [
      "Pass the anchor element ref to `pointAt`. `GlassCallout` measures the anchor relative to itself and bends its glass tip toward whichever edge faces the target.",
      "When layout shifts or the side changes, the tip repositions smoothly without manually specifying an arrow direction.",
    ],
    exampleFile: "HelpCallout.tsx",
    exampleCode: `const [anchor, setAnchor] = useState<HTMLElement | null>(null);
const [open, setOpen] = useState(true);

<GlassButton ref={setAnchor} onClick={() => setOpen((v) => !v)}>Info</GlassButton>
{open && <GlassCallout pointAt={anchor} radius={22}>{copy}</GlassCallout>}`,
  },
  search: {
    importLine: 'import { GlassSearchField } from "@moerat/liquid-glass/react";',
    noteTitle: "Folded trigger",
    noteParagraphs: [
      "With `expandable`, `GlassSearchField` starts as a circular glass icon button and expands smoothly into a full capsule input when clicked.",
      "Pressing `Escape` clears the current query first and collapses the field back into its button on a second press.",
    ],
    exampleFile: "SearchHeader.tsx",
    exampleCode: `const [query, setQuery] = useState("");

<GlassSearchField
  value={query}
  onValueChange={setQuery}
  placeholder="Search"
  expandable
/>`,
  },
  composer: {
    importLine: 'import { GlassComposer, GlassNotice } from "@moerat/liquid-glass/react";',
    noteTitle: "Send & notice",
    noteParagraphs: [
      "`GlassComposer` pairs a capsule text input with a tinted send button (`--lg-send`) that submits on `Enter` or click.",
      "Pair it with `GlassNotice` for transient feedback banners with optional undo actions and dismiss callbacks.",
    ],
    exampleFile: "MessageBar.tsx",
    exampleCode: `<GlassComposer
  placeholder="Message"
  onSend={(text) => setToast(\`Sent "\${text}"\`)}
/>
{toast && (
  <GlassNotice action={{ label: "Undo", onClick: undo }} onDismiss={clear}>
    {toast}
  </GlassNotice>
)}`,
  },
};
