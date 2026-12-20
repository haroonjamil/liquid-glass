import { glassTint } from "./tint";
import type { ComponentType } from "react";
import type { Backdrop, ComponentId } from "../site";
import {
  MorphDemo,
  PageControlDemo,
  PopoverDemo,
  ActionSheetDemo,
  ButtonDemo,
  CalloutDemo,
  ComposerDemo,
  DialogDemo,
  MaterialsDemo,
  MenuDemo,
  OverviewDemo,
  SearchDemo,
  SegmentedDemo,
  SelectDemo,
  SliderDemo,
  SurfaceDemo,
  TabBarDemo,
  ToolbarDemo,
  SwitchDemo,
} from "./catalog";

export type GroupId = "foundations" | "controls" | "bars" | "overlays" | "fields";

export const GROUPS: readonly { readonly id: GroupId; readonly label: string }[] = [
  { id: "foundations", label: "Foundations" },
  { id: "controls", label: "Controls" },
  { id: "bars", label: "Bars" },
  { id: "overlays", label: "Overlays" },
  { id: "fields", label: "Fields" },
];

export interface ControlOption {
  readonly value: string;
  readonly label: string;
}

export interface Control {
  readonly key: string;
  readonly label: string;
  readonly options: readonly ControlOption[];
}

export type Values = Readonly<Record<string, string>>;

export interface DemoProps {
  readonly values: Values;
  readonly backdrop: Backdrop;
}

export interface Entry {
  readonly id: ComponentId;
  readonly group: GroupId;
  readonly name: string;
  readonly exportName: string;
  readonly summary: string;
  readonly icon: ComponentId;
  readonly stageHeight?: number;
  readonly color: string;
  readonly controls: readonly Control[];
  readonly Demo: ComponentType<DemoProps>;
  readonly code: (values: Values) => string;
}

function propsLine(parts: readonly (string | null | undefined | false)[]): string {
  const kept = parts.filter((p): p is string => Boolean(p));
  return kept.length ? ` ${kept.join(" ")}` : "";
}

function tintProp(v: Values) {
  const tint = glassTint(v);
  return tint && `tint="${tint}"`;
}

export const REGISTRY: readonly Entry[] = [
  {
    id: "overview",
    group: "foundations",
    name: "Overview",
    exportName: "@moerat/liquid-glass",
    summary:
      "Liquid Glass for React: refraction, frost and rim light, drawn by one WebGL2 renderer in a worker.",
    icon: "overview",
    stageHeight: 380,
    controls: [],
    color: "",
    Demo: OverviewDemo,
    code: (
      v,
    ) => `import { GlassScene, GlassSurface, GlassSwitch } from "@moerat/liquid-glass/react";

export function App() {
  return (
    <GlassScene>
      <main>…your page…</main>
      <GlassSurface radius={28}${propsLine([tintProp(v)])}>
        <GlassSwitch defaultChecked${propsLine([v.color && `tint="${v.color}"`])} aria-label="Glass" />
      </GlassSurface>
    </GlassScene>
  );
}`,
  },
  {
    id: "surface",
    group: "foundations",
    name: "Surface",
    exportName: "GlassSurface",
    summary: "Any element can be glass. Drag this one and watch it bend what's behind.",
    icon: "surface",
    controls: [
      {
        key: "radius",
        label: "Radius",
        options: [
          { value: "28", label: "28" },
          { value: "capsule", label: "Capsule" },
          { value: "12", label: "12" },
        ],
      },
      {
        key: "corners",
        label: "Corners",
        options: [
          { value: "continuous", label: "Continuous" },
          { value: "circular", label: "Circular" },
        ],
      },
      {
        key: "floating",
        label: "Floating",
        options: [
          { value: "off", label: "Off" },
          { value: "on", label: "On" },
        ],
      },
    ],
    color: "",
    Demo: SurfaceDemo,
    code: (v) => {
      const r = v.radius === "capsule" ? 'radius="capsule"' : `radius={${v.radius ?? "28"}}`;
      const extra = propsLine([
        r,
        tintProp(v),
        v.corners === "circular" && "smoothing={0}",
        v.floating === "on" && "floating",
      ]);
      return `<GlassSurface${extra} style={{ width: 200, height: 120 }} />`;
    },
  },
  {
    id: "materials",
    group: "foundations",
    name: "Materials",
    exportName: "material",
    summary: "Regular glass frosts and tints what's behind it. Clear glass barely touches it.",
    icon: "materials",
    controls: [
      {
        key: "tint",
        label: "Tint",
        options: [
          { value: "default", label: "Default" },
          { value: "clear", label: "Clear" },
          { value: "tinted", label: "Tinted" },
        ],
      },
      {
        key: "adaptive",
        label: "Adaptive",
        options: [
          { value: "on", label: "On" },
          { value: "off", label: "Off" },
        ],
      },
    ],
    color: "",
    Demo: MaterialsDemo,
    code: (v) => {
      const sceneProps = propsLine([
        `tintAmount="${v.tint ?? "default"}"`,
        v.adaptive === "off" && "adaptive={false}",
      ]);
      return `<GlassScene${sceneProps}>
  <GlassSurface material="regular" radius={32}${propsLine([tintProp(v)])} />
  <GlassSurface material="clear" radius={32}${propsLine([tintProp(v)])} />
</GlassScene>`;
    },
  },
  {
    id: "morph",
    group: "foundations",
    name: "Morph",
    exportName: "GlassMorph",
    summary: "Tap the first button to merge the tools or spread them apart.",
    icon: "morph",
    color: "",
    Demo: MorphDemo,
    controls: [
      {
        key: "axis",
        label: "Axis",
        options: [
          { value: "horizontal", label: "Horizontal" },
          { value: "vertical", label: "Vertical" },
        ],
      },
    ],
    code: (v) => `const [expanded, setExpanded] = useState(true);
<GlassMorph expanded={expanded} orientation="${v.axis}"${propsLine([tintProp(v)])}>
  <GlassButton aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>Tools</GlassButton>
  <GlassButton>Draw</GlassButton>
  <GlassButton>Erase</GlassButton>
</GlassMorph>`,
  },
  {
    id: "button",
    group: "controls",
    name: "Button",
    exportName: "GlassButton",
    summary: "A real button that grows, lights up under the pointer and springs back.",
    icon: "button",
    controls: [
      {
        key: "material",
        label: "Material",
        options: [
          { value: "regular", label: "Regular" },
          { value: "clear", label: "Clear" },
        ],
      },
      {
        key: "specular",
        label: "Specular",
        options: [
          { value: "off", label: "Off" },
          { value: "on", label: "On" },
        ],
      },
    ],
    color: "",
    Demo: ButtonDemo,
    code: (v) => {
      const extra = propsLine([
        v.material === "clear" && 'material="clear"',
        v.specular === "on" && "specular",
        tintProp(v),
      ]);
      return `<GlassButton${extra} onClick={save}>Save</GlassButton>`;
    },
  },
  {
    id: "switch",
    group: "controls",
    name: "Switch",
    exportName: "GlassSwitch",
    summary: "A switch whose thumb lifts into a lens while you hold it.",
    icon: "switch",
    controls: [
      {
        key: "specular",
        label: "Specular",
        options: [
          { value: "off", label: "Off" },
          { value: "on", label: "On" },
        ],
      },
    ],
    color: "#34c759",
    Demo: SwitchDemo,
    code: (v) => {
      const extra = propsLine([`tint="${v.color}"`, v.specular === "on" && "specular"]);
      return `const [on, setOn] = useState(true);
<GlassSwitch checked={on} onCheckedChange={setOn}${extra} aria-label="Glass" />`;
    },
  },
  {
    id: "slider",
    group: "controls",
    name: "Slider",
    exportName: "GlassSlider",
    summary: "A slider whose thumb lifts into a lens while you drag it.",
    icon: "slider",
    controls: [
      {
        key: "step",
        label: "Step",
        options: [
          { value: "0", label: "Continuous" },
          { value: "10", label: "10" },
        ],
      },
    ],
    color: "#0088ff",
    Demo: SliderDemo,
    code: (v) => {
      const extra = propsLine([
        v.step === "10" ? "step={10} ticks" : "step={0}",
        `tint="${v.color}"`,
      ]);
      return `<GlassSlider defaultValue={40}${extra} onValueChange={setValue} aria-label="Level" />`;
    },
  },
  {
    id: "segmented",
    group: "controls",
    name: "Segmented",
    exportName: "GlassSegmented",
    summary: "Tabs or a choice, on a pill that stretches into a lens as you drag it.",
    icon: "segmented",
    controls: [
      {
        key: "material",
        label: "Material",
        options: [
          { value: "regular", label: "Regular" },
          { value: "clear", label: "Clear" },
        ],
      },
      {
        key: "floating",
        label: "Floating",
        options: [
          { value: "off", label: "Off" },
          { value: "on", label: "On" },
        ],
      },
    ],
    color: "",
    Demo: SegmentedDemo,
    code: (v) => {
      const extra = propsLine([
        v.material === "clear" && 'material="clear"',
        v.floating === "on" && "floating",
        tintProp(v),
      ]);
      return `<GlassSegmented kind="radio" defaultValue="week"${extra} aria-label="Period">
  <GlassSegmentedItem value="day">Day</GlassSegmentedItem>
  <GlassSegmentedItem value="week">Week</GlassSegmentedItem>
  <GlassSegmentedItem value="month">Month</GlassSegmentedItem>
</GlassSegmented>`;
    },
  },
  {
    id: "page-control",
    group: "controls",
    name: "Page Control",
    exportName: "GlassPageControl",
    summary: "Tap a dot or drag across the capsule to move between pages.",
    icon: "page-control",
    color: "",
    Demo: PageControlDemo,
    controls: [
      {
        key: "pages",
        label: "Pages",
        options: ["5", "7", "12"].map((value) => ({ value, label: value })),
      },
    ],
    code: (v) =>
      `<GlassPageControl count={${v.pages}} aria-label="Gallery page" onValueChange={setPage}${propsLine([tintProp(v)])} />`,
  },
  {
    id: "toolbar",
    group: "bars",
    name: "Toolbar",
    exportName: "GlassToolbar",
    summary: "A row of tools on one piece of glass, split into pieces by spacers.",
    icon: "toolbar",
    controls: [
      {
        key: "spacer",
        label: "Spacer",
        options: [
          { value: "flexible", label: "Flexible" },
          { value: "fixed", label: "Fixed" },
          { value: "none", label: "None" },
        ],
      },
      {
        key: "direction",
        label: "Direction",
        options: [
          { value: "horizontal", label: "Horizontal" },
          { value: "vertical", label: "Vertical" },
        ],
      },
    ],
    color: "",
    Demo: ToolbarDemo,
    code: (v) => {
      const vertical = v.direction === "vertical";
      const barProps = propsLine([
        tintProp(v),
        vertical ? 'orientation="vertical"' : "style={{ width: 320 }}",
      ]);
      const spacerLine =
        v.spacer === "none"
          ? ""
          : v.spacer === "fixed"
            ? '\n  <GlassToolbarSpacer sizing="fixed" />'
            : "\n  <GlassToolbarSpacer />";
      return `<GlassToolbar${barProps}>
  <GlassToolbarButton aria-label="Back">{back}</GlassToolbarButton>
  <GlassToolbarButton aria-label="Forward">{forward}</GlassToolbarButton>${spacerLine}
  <GlassToolbarButton aria-label="Share">{share}</GlassToolbarButton>
  <GlassToolbarButton aria-label="More">{more}</GlassToolbarButton>
</GlassToolbar>`;
    },
  },
  {
    id: "tab-bar",
    group: "bars",
    name: "Tab Bar",
    exportName: "GlassTabBar",
    summary: "The floating tab bar. Drag the selection and the bar stretches at its ends.",
    icon: "tab-bar",
    controls: [
      {
        key: "tabs",
        label: "Tabs",
        options: [
          { value: "3", label: "3" },
          { value: "4", label: "4" },
        ],
      },
      {
        key: "material",
        label: "Material",
        options: [
          { value: "regular", label: "Regular" },
          { value: "clear", label: "Clear" },
        ],
      },
    ],
    color: "",
    Demo: TabBarDemo,
    code: (v) => {
      const extra = propsLine([tintProp(v), v.material === "clear" && 'material="clear"']);
      const remaining =
        v.tabs === "3"
          ? '<GlassTab value="profile" icon={profile} label="Profile" />'
          : '<GlassTab value="library" icon={library} label="Library" />\n  <GlassTab value="settings" icon={settings} label="Settings" />';
      return `const [minimized, setMinimized] = useState(false);
<GlassTabBar minimized={minimized} onMinimizedChange={setMinimized} minimizeOnScroll defaultValue="home"${extra} aria-label="Sections">
  <GlassTab value="home" icon={home} label="Home" />
  <GlassTab value="search" icon={search} label="Search" />
  ${remaining}
</GlassTabBar>`;
    },
  },
  {
    id: "menu",
    group: "overlays",
    name: "Menu",
    exportName: "GlassMenu",
    summary: "A menu whose button morphs into its panel, and back.",
    icon: "menu",
    stageHeight: 580,
    controls: [
      {
        key: "opens",
        label: "Opens on",
        options: [
          { value: "click", label: "Click" },
          { value: "context", label: "Right-click" },
        ],
      },
      {
        key: "align",
        label: "Align",
        options: [
          { value: "end", label: "End" },
          { value: "center", label: "Center" },
          { value: "start", label: "Start" },
        ],
      },
      {
        key: "submenu",
        label: "Submenu",
        options: [
          { value: "stack", label: "Stack" },
          { value: "side", label: "Side" },
        ],
      },
      {
        key: "icons",
        label: "Icons",
        options: [
          { value: "on", label: "On" },
          { value: "off", label: "Off" },
        ],
      },
      {
        key: "material",
        label: "Material",
        options: [
          { value: "regular", label: "Regular" },
          { value: "clear", label: "Clear" },
        ],
      },
    ],
    color: "",
    Demo: MenuDemo,
    code: (v) => {
      const context = v.opens === "context";
      const root = context ? "GlassContextMenu" : "GlassMenu";
      const shared = propsLine([v.material === "clear" && 'material="clear"', tintProp(v)]);
      const icon = (name: string) => (v.icons === "off" ? "" : ` icon={icons.${name}}`);
      const trigger = context
        ? "<GlassContextMenuTrigger>Right-click or hold for options</GlassContextMenuTrigger>"
        : `<GlassMenuTrigger${shared} aria-label="More options" style={{ width: 44, height: 44 }}>•••</GlassMenuTrigger>`;
      return `import {
  ${root}, ${root}Trigger, GlassMenuPopup, GlassMenuItem,
  GlassMenuHeading, GlassMenuSeparator, GlassMenuActions,
  GlassMenuSubmenu, GlassMenuSubmenuTrigger, GlassMenuSubmenuPopup,
} from "@moerat/liquid-glass/react";

<${root}>
  ${trigger}
  <GlassMenuPopup aria-label="Options"${context ? "" : ` align="${v.align}"`}${shared}>
    <GlassMenuHeading>Options</GlassMenuHeading>
    <GlassMenuItem${icon("copy")} onSelect={copy}>Copy</GlassMenuItem>
    <GlassMenuItem${icon("share")} subtitle="Send to a contact" onSelect={share}>Share</GlassMenuItem>
    <GlassMenuItem${icon("heart")} role="menuitemcheckbox" checked={favorite} onSelect={() => setFavorite(!favorite)}>Favorite</GlassMenuItem>
    <GlassMenuSeparator />
    <GlassMenuSubmenu presentation="${v.submenu}">
      <GlassMenuSubmenuTrigger${icon("sort")}>Sort By</GlassMenuSubmenuTrigger>
      <GlassMenuSubmenuPopup${v.submenu === "side" && v.align === "end" ? ' side="left"' : ""}${shared}>
        {["Name", "Date", "Size"].map(option => (
          <GlassMenuItem key={option} role="menuitemradio" checked={sort === option}
            onSelect={() => setSort(option)}>{option}</GlassMenuItem>
        ))}
      </GlassMenuSubmenuPopup>
    </GlassMenuSubmenu>
    <GlassMenuSeparator />
    <GlassMenuActions aria-label="Edit">
      <GlassMenuItem${icon("cut")} onSelect={cut}>Cut</GlassMenuItem>
      <GlassMenuItem${icon("paste")} onSelect={paste}>Paste</GlassMenuItem>
      <GlassMenuItem${icon("duplicate")} onSelect={duplicate}>Duplicate</GlassMenuItem>
    </GlassMenuActions>
    <GlassMenuSeparator />
    <GlassMenuItem${icon("archive")} disabled>Archive</GlassMenuItem>
    <GlassMenuItem${icon("trash")} destructive onSelect={remove}>Delete</GlassMenuItem>
    <GlassMenuItem${icon("pin")} closeOnSelect={false} onSelect={pin}>Keep Open</GlassMenuItem>
    <GlassMenuSeparator />
    <GlassMenuItem${icon("clock")} onSelect={recent}>Recent Item</GlassMenuItem>
  </GlassMenuPopup>
</${root}>`;
    },
  },
  {
    id: "select",
    group: "overlays",
    name: "Select",
    exportName: "GlassSelect",
    summary: "A select with icons, groups, scrollable lists, sizes, invalid and disabled states.",
    icon: "select",
    stageHeight: 380,
    controls: [
      {
        key: "preset",
        label: "List",
        options: [
          { value: "groups", label: "Groups" },
          { value: "scrollable", label: "Scrollable" },
          { value: "plans", label: "Descriptions" },
        ],
      },
      {
        key: "icons",
        label: "Icons",
        options: [
          { value: "on", label: "On" },
          { value: "off", label: "Off" },
        ],
      },
      {
        key: "state",
        label: "State",
        options: [
          { value: "default", label: "Default" },
          { value: "invalid", label: "Invalid" },
          { value: "disabled", label: "Disabled" },
        ],
      },
      {
        key: "size",
        label: "Size",
        options: [
          { value: "default", label: "Default" },
          { value: "sm", label: "Small" },
        ],
      },
      {
        key: "placement",
        label: "Placement",
        options: [
          { value: "over", label: "Over trigger" },
          { value: "below", label: "Below trigger" },
        ],
      },
      {
        key: "material",
        label: "Material",
        options: [
          { value: "regular", label: "Regular" },
          { value: "clear", label: "Clear" },
        ],
      },
    ],
    color: "",
    Demo: SelectDemo,
    code: (v) => {
      const shared = propsLine([v.material === "clear" && 'material="clear"', tintProp(v)]);
      const rootExtra = propsLine([
        v.state === "invalid" && "invalid",
        v.state === "disabled" && "disabled",
      ]);
      const triggerExtra = propsLine([v.size === "sm" && 'size="sm"', shared.trim()]);
      const popupExtra = propsLine([
        v.placement === "below" && "alignItemWithTrigger={false}",
        shared.trim(),
      ]);
      const icon = (name: string) => (v.icons === "off" ? "" : ` icon={icons.${name}}`);
      if (v.preset === "plans") {
        return `import {
  GlassSelect, GlassSelectTrigger, GlassSelectPopup,
  GlassSelectGroup, GlassSelectLabel, GlassSelectOption,
} from "@moerat/liquid-glass/react";

<GlassSelect defaultValue="pro" placeholder="Select a plan"${rootExtra}>
  <GlassSelectTrigger aria-label="Plan"${triggerExtra} />
  <GlassSelectPopup${popupExtra}>
    <GlassSelectGroup>
      <GlassSelectLabel>Plan</GlassSelectLabel>
      <GlassSelectOption value="starter"${icon("spark")} description="For individuals getting started.">Starter</GlassSelectOption>
      <GlassSelectOption value="pro"${icon("layers")} description="For growing teams and shared workspaces.">Pro</GlassSelectOption>
      <GlassSelectOption value="enterprise"${icon("shield")} description="Custom limits, SSO and priority support.">Enterprise</GlassSelectOption>
    </GlassSelectGroup>
  </GlassSelectPopup>
</GlassSelect>`;
      }
      if (v.preset === "scrollable") {
        return `import {
  GlassSelect, GlassSelectTrigger, GlassSelectPopup,
  GlassSelectGroup, GlassSelectLabel, GlassSelectOption, GlassSelectSeparator,
} from "@moerat/liquid-glass/react";

<GlassSelect placeholder="Select a timezone"${rootExtra}>
  <GlassSelectTrigger aria-label="Timezone"${triggerExtra} />
  <GlassSelectPopup maxHeight={260}${popupExtra}>
    <GlassSelectGroup>
      <GlassSelectLabel>North America</GlassSelectLabel>
      <GlassSelectOption value="est"${icon("globe")}>Eastern Standard Time</GlassSelectOption>
      <GlassSelectOption value="pst"${icon("globe")}>Pacific Standard Time</GlassSelectOption>
    </GlassSelectGroup>
    <GlassSelectSeparator />
    <GlassSelectGroup>
      <GlassSelectLabel>Europe & Africa</GlassSelectLabel>
      <GlassSelectOption value="gmt"${icon("globe")}>Greenwich Mean Time</GlassSelectOption>
      <GlassSelectOption value="cet"${icon("globe")}>Central European Time</GlassSelectOption>
    </GlassSelectGroup>
  </GlassSelectPopup>
</GlassSelect>`;
      }
      return `import {
  GlassSelect, GlassSelectTrigger, GlassSelectPopup,
  GlassSelectGroup, GlassSelectLabel, GlassSelectOption, GlassSelectSeparator,
} from "@moerat/liquid-glass/react";

<GlassSelect defaultValue="apple" placeholder="Select a fruit"${rootExtra}>
  <GlassSelectTrigger aria-label="Fruit"${triggerExtra} />
  <GlassSelectPopup${popupExtra}>
    <GlassSelectGroup>
      <GlassSelectLabel>Fruits</GlassSelectLabel>
      <GlassSelectOption value="apple"${icon("apple")}>Apple</GlassSelectOption>
      <GlassSelectOption value="banana"${icon("banana")}>Banana</GlassSelectOption>
      <GlassSelectOption value="blueberry"${icon("berry")} disabled>Blueberry</GlassSelectOption>
      <GlassSelectOption value="grapes"${icon("grapes")}>Grapes</GlassSelectOption>
    </GlassSelectGroup>
    <GlassSelectSeparator />
    <GlassSelectGroup>
      <GlassSelectLabel>Vegetables</GlassSelectLabel>
      <GlassSelectOption value="carrot"${icon("leaf")}>Carrot</GlassSelectOption>
      <GlassSelectOption value="broccoli"${icon("leaf")}>Broccoli</GlassSelectOption>
    </GlassSelectGroup>
  </GlassSelectPopup>
</GlassSelect>`;
    },
  },
  {
    id: "dialog",
    group: "overlays",
    name: "Dialog",
    exportName: "GlassDialog",
    summary: "A floating Liquid Glass alert with concentric pill actions and spring motion.",
    icon: "dialog",
    stageHeight: 380,
    controls: [
      {
        key: "variant",
        label: "Variant",
        options: [
          { value: "default", label: "Default" },
          { value: "destructive", label: "Destructive" },
        ],
      },
      {
        key: "actions",
        label: "Actions",
        options: [
          { value: "horizontal", label: "Row" },
          { value: "vertical", label: "Stack" },
        ],
      },
      {
        key: "backdrop",
        label: "Backdrop",
        options: [
          { value: "on", label: "On" },
          { value: "off", label: "Off" },
        ],
      },
      {
        key: "material",
        label: "Material",
        options: [
          { value: "regular", label: "Regular" },
          { value: "clear", label: "Clear" },
        ],
      },
    ],
    color: "",
    Demo: DialogDemo,
    code: (v) => {
      const destructive = v.variant === "destructive";
      const popupExtra = propsLine([
        v.backdrop === "off" && "backdrop={false}",
        v.material === "clear" && 'material="clear"',
        tintProp(v),
      ]);
      const actionsExtra = propsLine([v.actions === "vertical" && 'direction="vertical"']);
      return `import {
  GlassDialog, GlassDialogTrigger, GlassDialogPopup,
  GlassDialogTitle, GlassDialogDescription,
  GlassDialogActions, GlassDialogAction, GlassDialogClose,
} from "@moerat/liquid-glass/react";

<GlassDialog role="alertdialog">
  <GlassDialogTrigger>Show alert</GlassDialogTrigger>
  <GlassDialogPopup${popupExtra}>
    <GlassDialogTitle>${destructive ? "Delete this conversation?" : "Save this message as a draft?"}</GlassDialogTitle>
    <GlassDialogDescription>
      ${destructive ? "This conversation and all of its messages will be permanently removed from your devices." : "This message has not been sent and contains unsaved changes. You can save it as a draft to work on later."}
    </GlassDialogDescription>
    <GlassDialogActions${actionsExtra}>
      <GlassDialogClose>Cancel</GlassDialogClose>
      <GlassDialogAction variant="${destructive ? "destructive" : "primary"}" onClick={confirm}>
        ${destructive ? "Delete" : "OK"}
      </GlassDialogAction>
    </GlassDialogActions>
  </GlassDialogPopup>
</GlassDialog>`;
    },
  },
  {
    id: "popover",
    group: "overlays",
    name: "Popover",
    exportName: "GlassPopover",
    summary: "A floating settings panel anchored to its button.",
    icon: "popover",
    color: "",
    stageHeight: 420,
    Demo: PopoverDemo,
    controls: [
      {
        key: "arrow",
        label: "Arrow",
        options: [
          { value: "on", label: "On" },
          { value: "off", label: "Off" },
        ],
      },
    ],
    code: (v) => `<GlassPopover>
  <GlassPopoverTrigger>Settings</GlassPopoverTrigger>
  <GlassPopoverPopup aria-label="Settings"${propsLine([tintProp(v), v.arrow === "off" && "arrow={false}"])}>
    <label>Notifications <GlassSwitch defaultChecked /></label>
  </GlassPopoverPopup>
</GlassPopover>`,
  },
  {
    id: "action-sheet",
    group: "overlays",
    name: "Action Sheet",
    exportName: "GlassActionSheet",
    summary: "A stack of choices that slides up from the bottom edge.",
    icon: "action-sheet",
    color: "",
    stageHeight: 420,
    Demo: ActionSheetDemo,
    controls: [
      {
        key: "backdrop",
        label: "Dim backdrop",
        options: [
          { value: "on", label: "On" },
          { value: "off", label: "Off" },
        ],
      },
    ],
    code: (v) => `<GlassActionSheet>
  <GlassActionSheetTrigger>Close draft</GlassActionSheetTrigger>
  <GlassActionSheetPopup${propsLine([tintProp(v), v.backdrop === "off" && "backdrop={false}"])}>
    <GlassActionSheetTitle>Keep this draft?</GlassActionSheetTitle>
    <GlassActionSheetAction onClick={saveDraft}>Save Draft</GlassActionSheetAction>
    <GlassActionSheetAction variant="destructive" onClick={deleteDraft}>Delete Draft</GlassActionSheetAction>
    <GlassActionSheetAction variant="cancel">Cancel</GlassActionSheetAction>
  </GlassActionSheetPopup>
</GlassActionSheet>`,
  },
  {
    id: "callout",
    group: "overlays",
    name: "Callout",
    exportName: "GlassCallout",
    summary: "A floating panel whose tip points at what it explains.",
    icon: "callout",
    controls: [
      {
        key: "side",
        label: "Side",
        options: [
          { value: "above", label: "Above" },
          { value: "below", label: "Below" },
          { value: "right", label: "Right" },
        ],
      },
    ],
    color: "",
    Demo: CalloutDemo,
    code: (v) => `const [anchor, setAnchor] = useState<HTMLElement | null>(null);
<GlassButton ref={setAnchor}${propsLine([tintProp(v)])}>Info</GlassButton>
<GlassCallout pointAt={anchor}${propsLine([tintProp(v)])}>Callouts point at what they explain.</GlassCallout>`,
  },
  {
    id: "search",
    group: "fields",
    name: "Search",
    exportName: "GlassSearchField",
    summary: "A search field on glass that can start folded into a button.",
    icon: "search",
    controls: [
      {
        key: "folded",
        label: "Folded",
        options: [
          { value: "off", label: "Off" },
          { value: "on", label: "On" },
        ],
      },
      {
        key: "focusRing",
        label: "Focus ring",
        options: [
          { value: "on", label: "On" },
          { value: "off", label: "Off" },
        ],
      },
    ],
    color: "",
    Demo: SearchDemo,
    code: (v) => {
      const extra = propsLine([
        tintProp(v),
        v.folded === "on" && "expandable",
        v.focusRing === "off" && "focusRing={false}",
      ]);
      return `<GlassSearchField placeholder="Search"${extra} onValueChange={setQuery} />`;
    },
  },
  {
    id: "composer",
    group: "fields",
    name: "Composer",
    exportName: "GlassComposer",
    summary: "A message field with a send button, on glass.",
    icon: "composer",
    controls: [],
    color: "",
    Demo: ComposerDemo,
    code: (v) =>
      `<GlassComposer${propsLine([tintProp(v)])} placeholder="Message" onSend={(text) => send(text)} />`,
  },
];

export const ENTRY_BY_ID: ReadonlyMap<ComponentId, Entry> = new Map(
  REGISTRY.map((entry) => [entry.id, entry]),
);

export function defaultValuesOf(entry: Entry): Values {
  const out: Record<string, string> = { color: entry.color, strength: "regular" };
  for (const control of entry.controls) {
    out[control.key] = control.options[0]?.value ?? "";
  }
  return out;
}

export function neighboursOf(id: ComponentId): { readonly prev?: Entry; readonly next?: Entry } {
  const index = REGISTRY.findIndex((entry) => entry.id === id);
  if (index < 0) return {};
  return {
    prev: index > 0 ? REGISTRY[index - 1] : undefined,
    next: index + 1 < REGISTRY.length ? REGISTRY[index + 1] : undefined,
  };
}
