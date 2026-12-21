import {
  GlassGroup,
  GlassMorph,
  GlassPageControl,
  GlassPopover,
  GlassPopoverTrigger,
  GlassPopoverPopup,
  GlassActionSheet,
  GlassActionSheetTrigger,
  GlassActionSheetTitle,
  GlassActionSheetPopup,
  GlassActionSheetAction,
  GlassButton,
  GlassCallout,
  GlassComposer,
  GlassDialog,
  GlassDialogAction,
  GlassDialogActions,
  GlassDialogClose,
  GlassDialogDescription,
  GlassDialogPopup,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassNotice,
  GlassSearchField,
  GlassSegmented,
  GlassSegmentedItem,
  GlassSelect,
  GlassSelectGroup,
  GlassSelectLabel,
  GlassSelectOption,
  GlassSelectPopup,
  GlassSelectSeparator,
  GlassSelectTrigger,
  GlassSlider,
  GlassSurface,
  GlassSwitch,
  GlassTab,
  GlassTabBar,
  GlassToolbar,
  GlassToolbarButton,
  GlassToolbarSpacer,
} from "@moerat/liquid-glass/react";
import { Fragment, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import {
  BackIcon,
  ComponentIcon,
  ForwardIcon,
  HomeTabIcon,
  LibraryTabIcon,
  ProfileTabIcon,
  MoreIcon,
  PlusIcon,
  SettingsTabIcon,
  ShareIcon,
} from "../icons";
import { glassTint } from "./tint";
import type { DemoProps } from "./registry";

export function OverviewDemo({ values }: DemoProps) {
  return (
    <GlassSurface tint={glassTint(values)} className="demo-overview-panel" radius={28}>
      <div className="demo-overview-row">
        <span className="demo-stage-label">Glass</span>
        <GlassSwitch defaultChecked tint={values.color || undefined} aria-label="Glass" />
      </div>
      <GlassSlider
        tint={values.color || undefined}
        defaultValue={60}
        step={0}
        aria-label="Level"
        className="demo-full"
      />
      <GlassSegmented
        tint={glassTint(values)}
        kind="radio"
        defaultValue="week"
        aria-label="Period"
        className="demo-full"
      >
        <GlassSegmentedItem value="day">Day</GlassSegmentedItem>
        <GlassSegmentedItem value="week">Week</GlassSegmentedItem>
        <GlassSegmentedItem value="month">Month</GlassSegmentedItem>
      </GlassSegmented>
    </GlassSurface>
  );
}

export function SurfaceDemo({ values }: DemoProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  } | null>(null);
  const pos = useRef({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const radius = values.radius === "capsule" ? "capsule" : values.radius === "12" ? 12 : 28;
  const smoothing = values.corners === "circular" ? 0 : 1;
  const floating = values.floating === "on";

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = surfaceRef.current;
    const host = hostRef.current;
    if (!el || !host) return;
    el.style.transition = "";
    const maxX = Math.max(0, (host.clientWidth - el.offsetWidth) / 2 - 12);
    const maxY = Math.max(0, (host.clientHeight - el.offsetHeight) / 2 - 12);
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: pos.current.x,
      originY: pos.current.y,
      minX: -maxX,
      maxX,
      minY: -maxY,
      maxY,
    };
    el.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    const el = surfaceRef.current;
    if (!state || !el || event.pointerId !== state.pointerId) return;
    const x = Math.min(
      state.maxX,
      Math.max(state.minX, state.originX + event.clientX - state.startX),
    );
    const y = Math.min(
      state.maxY,
      Math.max(state.minY, state.originY + event.clientY - state.startY),
    );
    pos.current = { x, y };
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current || event.pointerId !== drag.current.pointerId) return;
    drag.current = null;
    setDragging(false);
  };

  const onDoubleClick = () => {
    const el = surfaceRef.current;
    if (!el) return;
    pos.current = { x: 0, y: 0 };
    el.style.transition = "transform 420ms var(--ease-out)";
    el.style.transform = "translate(0px, 0px)";
  };

  return (
    <div ref={hostRef} className="demo-fill-center">
      <GlassSurface
        ref={surfaceRef}
        tint={glassTint(values)}
        radius={radius}
        smoothing={smoothing}
        floating={floating}
        className="demo-surface-box"
        data-dragging={dragging ? "" : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={onDoubleClick}
      />
    </div>
  );
}

export function MaterialsDemo({ values }: DemoProps) {
  return (
    <div className="demo-materials">
      <div className="demo-material-item">
        <GlassSurface
          tint={glassTint(values)}
          material="regular"
          radius={32}
          className="demo-material-square"
        />
        <span className="demo-stage-dim">Regular</span>
      </div>
      <div className="demo-material-item">
        <GlassSurface
          tint={glassTint(values)}
          material="clear"
          radius={32}
          className="demo-material-square"
        />
        <span className="demo-stage-dim">Clear</span>
      </div>
    </div>
  );
}

export function ButtonDemo({ values }: DemoProps) {
  const material = values.material === "clear" ? "clear" : "regular";
  const specular = values.specular === "on";
  return (
    <GlassGroup className="demo-row-12" tint={glassTint(values)} material={material}>
      <GlassButton specular={specular}>Cancel</GlassButton>
      <GlassButton specular={specular}>Save</GlassButton>
      <GlassButton specular={specular} radius="capsule" aria-label="Add" className="demo-icon-btn">
        <PlusIcon size={16} />
      </GlassButton>
    </GlassGroup>
  );
}

export function SwitchDemo({ values }: DemoProps) {
  const tint = values.color;
  const specular = values.specular === "on";
  return <GlassSwitch defaultChecked tint={tint} specular={specular} aria-label="Glass" />;
}

export function SliderDemo({ values }: DemoProps) {
  const [level, setLevel] = useState(40);
  const stepped = values.step === "10";
  const tint = values.color;
  return (
    <div className="demo-slider-wrap">
      <GlassSlider
        value={level}
        onValueChange={setLevel}
        step={stepped ? 10 : 0}
        weight={values.weight && values.weight !== "auto" ? Number(values.weight) : undefined}
        ticks={stepped}
        tint={tint}
        aria-label="Level"
        className="demo-slider"
      />
      <output className="demo-slider-readout">{Math.round(level)}</output>
    </div>
  );
}

export function SegmentedDemo({ values }: DemoProps) {
  const material = values.material === "clear" ? "clear" : "regular";
  const floating = values.floating === "on";
  return (
    <GlassSegmented
      kind="radio"
      defaultValue="week"
      tint={glassTint(values)}
      material={material}
      floating={floating}
      aria-label="Period"
    >
      <GlassSegmentedItem value="day">Day</GlassSegmentedItem>
      <GlassSegmentedItem value="week">Week</GlassSegmentedItem>
      <GlassSegmentedItem value="month">Month</GlassSegmentedItem>
    </GlassSegmented>
  );
}

export function ToolbarDemo({ values }: DemoProps) {
  const vertical = values.direction === "vertical";
  const spacer = values.spacer ?? "flexible";
  return (
    <GlassToolbar
      tint={glassTint(values)}
      orientation={vertical ? "vertical" : "horizontal"}
      style={vertical ? undefined : { width: 320 }}
      aria-label="Tools"
    >
      <GlassToolbarButton aria-label="Back">
        <BackIcon />
      </GlassToolbarButton>
      <GlassToolbarButton aria-label="Forward">
        <ForwardIcon />
      </GlassToolbarButton>
      {spacer === "flexible" && <GlassToolbarSpacer sizing="flexible" />}
      {spacer === "fixed" && <GlassToolbarSpacer sizing="fixed" />}
      <GlassToolbarButton aria-label="Share">
        <ShareIcon />
      </GlassToolbarButton>
      <GlassToolbarButton aria-label="More">
        <MoreIcon />
      </GlassToolbarButton>
    </GlassToolbar>
  );
}

const TAB_LABELS: Record<string, string> = {
  home: "Home",
  search: "Search",
  library: "Library",
  profile: "Profile",
  settings: "Settings",
};

export function TabBarDemo({ values }: DemoProps) {
  const [minimized, setMinimized] = useState(false);
  const [tab, setTab] = useState("home");
  const showFour = values.tabs !== "3";
  const material = values.material === "clear" ? "clear" : "regular";
  const activeTab = (showFour ? tab === "profile" : tab === "settings" || tab === "library")
    ? "home"
    : tab;

  return (
    <div className="demo-tabbar-stage">
      <div className="demo-tabbar-current demo-stage-dim">{TAB_LABELS[activeTab] ?? activeTab}</div>
      <GlassButton className="demo-toggle-bar" onClick={() => setMinimized(!minimized)}>
        {minimized ? "Expand" : "Minimize"}
      </GlassButton>
      <div className="demo-tabbar-dock">
        <GlassTabBar
          data-fps-fold={minimized ? "Minimize" : "Expand"}
          tint={glassTint(values)}
          minimized={minimized}
          onMinimizedChange={setMinimized}
          value={activeTab}
          onValueChange={setTab}
          material={material}
          aria-label="Sections"
        >
          <GlassTab value="home" icon={<HomeTabIcon />} label="Home" />
          <GlassTab value="search" icon={<ComponentIcon id="search" size={28} />} label="Search" />
          {showFour ? (
            <GlassTab value="library" icon={<LibraryTabIcon />} label="Library" />
          ) : (
            <GlassTab value="profile" icon={<ProfileTabIcon />} label="Profile" />
          )}
          {showFour && <GlassTab value="settings" icon={<SettingsTabIcon />} label="Settings" />}
        </GlassTabBar>
      </div>
    </div>
  );
}

export function MorphDemo({ values }: DemoProps) {
  const [expanded, setExpanded] = useState(true);
  const [selected, setSelected] = useState("home");
  return (
    <GlassMorph
      expanded={expanded}
      orientation={values.axis === "vertical" ? "vertical" : "horizontal"}
      tint={glassTint(values)}
      className="demo-morph"
    >
      <GlassButton
        aria-label={expanded ? "Collapse tools" : "Expand tools"}
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <PlusIcon size={24} />
      </GlassButton>
      {(
        [
          ["home", HomeTabIcon],
          ["library", LibraryTabIcon],
          ["profile", ProfileTabIcon],
        ] as const
      ).map(([item, Icon]) => (
        <GlassButton
          key={item}
          aria-label={TAB_LABELS[item]}
          aria-pressed={selected === item}
          onClick={() => setSelected(item)}
        >
          <Icon />
        </GlassButton>
      ))}
    </GlassMorph>
  );
}

export function PageControlDemo({ values }: DemoProps) {
  const count = Number(values.pages);
  const [page, setPage] = useState(0);
  const index = Math.min(count - 1, page);
  return (
    <div className="demo-pages">
      <output className="demo-stage-dim">
        {index + 1} / {count}
      </output>
      <GlassPageControl
        count={count}
        value={index}
        onValueChange={setPage}
        tint={glassTint(values)}
        aria-label="Gallery page"
      />
    </div>
  );
}

export function PopoverDemo({ values }: DemoProps) {
  const [side, setSide] = useState<"auto" | "top" | "bottom">("bottom");
  const [align, setAlign] = useState<"start" | "center" | "end">("center");
  const [replace, setReplace] = useState(false);
  const [material, setMaterial] = useState<"regular" | "clear">("regular");
  const row = <T extends string>(
    label: string,
    options: T[],
    value: T,
    change: (next: T) => void,
  ) => (
    <div className="demo-option">
      <span>{label}</span>
      <GlassSelect
        value={value}
        onValueChange={(next) => {
          const option = options.find((item) => item === next);
          if (option) change(option);
        }}
      >
        <GlassSelectTrigger aria-label={label} />
        <GlassSelectPopup width={150}>
          {options.map((option) => (
            <GlassSelectOption key={option} value={option}>
              {option[0]!.toUpperCase() + option.slice(1)}
            </GlassSelectOption>
          ))}
        </GlassSelectPopup>
      </GlassSelect>
    </div>
  );
  return (
    <div className="demo-popover" data-side={side}>
      <GlassPopover defaultOpen>
        <GlassPopoverTrigger className="menu-more" aria-label="Display settings">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M3 7h4m5 0h9M3 17h9m5 0h4" />
            <circle cx="9.5" cy="7" r="2.5" />
            <circle cx="14.5" cy="17" r="2.5" />
          </svg>
        </GlassPopoverTrigger>
        <GlassPopoverPopup
          aria-label="Display settings"
          width={284}
          autoFocus={false}
          side={side}
          align={align}
          replaceTrigger={replace}
          data-fps-replace={replace ? "" : undefined}
          arrow={values.arrow !== "off"}
          material={material}
          tint={glassTint(values)}
        >
          {row("Material", ["regular", "clear"], material, setMaterial)}
          {row("Side", ["auto", "top", "bottom"], side, setSide)}
          {row("Align", ["start", "center", "end"], align, setAlign)}
          <div className="demo-option">
            <span>Replace trigger</span>
            <GlassSwitch
              aria-label="Replace trigger"
              checked={replace}
              onCheckedChange={setReplace}
            />
          </div>
        </GlassPopoverPopup>
      </GlassPopover>
    </div>
  );
}

export function ActionSheetDemo({ values }: DemoProps) {
  const [status, setStatus] = useState("");
  const [interacted, setInteracted] = useState(false);
  return (
    <GlassActionSheet defaultOpen onOpenChange={() => setInteracted(true)}>
      <div className="demo-pages demo-sheet-trigger">
        <GlassActionSheetTrigger>Close draft</GlassActionSheetTrigger>
        <output className="demo-stage-dim">{status}</output>
      </div>
      <GlassActionSheetPopup
        contained
        autoFocus={interacted}
        tint={glassTint(values)}
        backdrop={values.backdrop !== "off"}
      >
        <GlassActionSheetTitle>Keep this draft?</GlassActionSheetTitle>
        <GlassActionSheetAction onClick={() => setStatus("Draft saved")}>
          Save Draft
        </GlassActionSheetAction>
        <GlassActionSheetAction variant="destructive" onClick={() => setStatus("Draft deleted")}>
          Delete Draft
        </GlassActionSheetAction>
        <GlassActionSheetAction variant="cancel" onClick={() => setStatus("")}>
          Cancel
        </GlassActionSheetAction>
      </GlassActionSheetPopup>
    </GlassActionSheet>
  );
}

export { MenuDemo } from "./MenuDemo";

function SelectSvg({ children }: { readonly children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.45}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const SELECT_ICONS = {
  apple: (
    <SelectSvg>
      <path d="M8 4.2c1.2-1.4 3.6-1.1 4.2.9.6 2-.3 5.2-1.8 6.9-.7.8-1.6.9-2.4.4-.8.5-1.7.4-2.4-.4C4.1 10.3 3.2 7.1 3.8 5.1 4.4 3.1 6.8 2.8 8 4.2Z" />
      <path d="M8 4.2c.2-1.2 1-2.1 2-2.4" />
    </SelectSvg>
  ),
  banana: (
    <SelectSvg>
      <path d="M3.2 11.4c3.3 1.4 7.7-.6 9.2-5.1.3-.9.5-1.8.4-2.5-.9 2.3-3.1 4.6-6.2 5.4-1.3.3-2.5.3-3.4.1-.5.6-.5 1.7 0 2.1Z" />
    </SelectSvg>
  ),
  berry: (
    <SelectSvg>
      <circle cx="8" cy="9" r="4.2" />
      <path d="M6.4 4.8 8 6l1.6-1.2" />
    </SelectSvg>
  ),
  grapes: (
    <SelectSvg>
      <circle cx="6.2" cy="7.2" r="1.7" />
      <circle cx="9.8" cy="7.2" r="1.7" />
      <circle cx="8" cy="10.2" r="1.7" />
      <path d="M8 5.4V2.8M8 3.6c1-.8 2-.9 2.8-.5" />
    </SelectSvg>
  ),
  leaf: (
    <SelectSvg>
      <path d="M13 3c-5.2 0-9 3.1-9 8.5 0 .6.1 1.1.2 1.5C9.5 13 13 9.2 13 3Z" />
      <path d="M4.2 12.8 9.2 7.8" />
    </SelectSvg>
  ),
  globe: (
    <SelectSvg>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M2.7 8h10.6M8 2.5c1.6 1.5 2.4 3.4 2.4 5.5S9.6 12 8 13.5C6.4 12 5.6 10.1 5.6 8S6.4 4 8 2.5Z" />
    </SelectSvg>
  ),
  spark: (
    <SelectSvg>
      <path d="M8 2.4 9.5 6.5 13.6 8 9.5 9.5 8 13.6 6.5 9.5 2.4 8 6.5 6.5 8 2.4Z" />
    </SelectSvg>
  ),
  layers: (
    <SelectSvg>
      <path d="M8 2.8 13.5 6 8 9.2 2.5 6 8 2.8Z" />
      <path d="M2.5 9.2 8 12.4l5.5-3.2" />
    </SelectSvg>
  ),
  shield: (
    <SelectSvg>
      <path d="M8 2.4 12.8 4.4v3.8c0 2.9-2 4.8-4.8 5.6-2.8-.8-4.8-2.7-4.8-5.6V4.4L8 2.4Z" />
    </SelectSvg>
  ),
} as const;

const FRUITS: readonly {
  readonly value: string;
  readonly label: string;
  readonly icon: keyof typeof SELECT_ICONS;
  readonly disabled?: boolean;
}[] = [
  { value: "apple", label: "Apple", icon: "apple" },
  { value: "banana", label: "Banana", icon: "banana" },
  { value: "blueberry", label: "Blueberry", icon: "berry", disabled: true },
  { value: "grapes", label: "Grapes", icon: "grapes" },
];

const VEGETABLES: readonly { readonly value: string; readonly label: string }[] = [
  { value: "carrot", label: "Carrot" },
  { value: "broccoli", label: "Broccoli" },
  { value: "spinach", label: "Spinach" },
];

const TIMEZONES: readonly {
  readonly group: string;
  readonly items: readonly { readonly value: string; readonly label: string }[];
}[] = [
  {
    group: "North America",
    items: [
      { value: "est", label: "Eastern Standard Time" },
      { value: "cst", label: "Central Standard Time" },
      { value: "mst", label: "Mountain Standard Time" },
      { value: "pst", label: "Pacific Standard Time" },
      { value: "akst", label: "Alaska Standard Time" },
      { value: "hst", label: "Hawaii Standard Time" },
    ],
  },
  {
    group: "Europe & Africa",
    items: [
      { value: "gmt", label: "Greenwich Mean Time" },
      { value: "cet", label: "Central European Time" },
      { value: "eet", label: "Eastern European Time" },
      { value: "cat", label: "Central Africa Time" },
      { value: "eat", label: "East Africa Time" },
    ],
  },
  {
    group: "Asia & Pacific",
    items: [
      { value: "ist", label: "India Standard Time" },
      { value: "cst_cn", label: "China Standard Time" },
      { value: "jst", label: "Japan Standard Time" },
      { value: "kst", label: "Korea Standard Time" },
      { value: "aest", label: "Australian Eastern Time" },
      { value: "nzst", label: "New Zealand Standard Time" },
    ],
  },
];

const PLANS: readonly {
  readonly value: string;
  readonly label: string;
  readonly description: string;
  readonly icon: keyof typeof SELECT_ICONS;
}[] = [
  {
    value: "starter",
    label: "Starter",
    description: "For individuals getting started.",
    icon: "spark",
  },
  {
    value: "pro",
    label: "Pro",
    description: "For growing teams and shared workspaces.",
    icon: "layers",
  },
  {
    value: "enterprise",
    label: "Enterprise",
    description: "Custom limits, SSO and priority support.",
    icon: "shield",
  },
];

export function SelectDemo({ values }: DemoProps) {
  const preset = values.preset ?? "groups";
  const withIcons = values.icons !== "off";
  const state = values.state ?? "default";
  const size = values.size === "sm" ? "sm" : "default";
  const alignItem = values.placement !== "below";
  const material = values.material === "clear" ? "clear" : "regular";
  const tint = glassTint(values);
  const invalid = state === "invalid";
  const disabled = state === "disabled";
  const placeholder =
    preset === "scrollable"
      ? "Select a timezone"
      : preset === "plans"
        ? "Select a plan"
        : "Select a fruit";

  return (
    <div className="demo-select-stage">
      <div className="demo-select-field">
        <GlassSelect
          key={preset}
          placeholder={placeholder}
          defaultValue={preset === "plans" ? "pro" : preset === "groups" ? "apple" : null}
          invalid={invalid}
          disabled={disabled}
        >
          <GlassSelectTrigger
            aria-label={placeholder}
            size={size}
            icon={withIcons && preset === "scrollable" ? SELECT_ICONS.globe : undefined}
            material={material}
            tint={tint}
            className={preset === "scrollable" ? "demo-select-trigger-wide" : "demo-select-trigger"}
          />
          <GlassSelectPopup
            align="center"
            alignItemWithTrigger={alignItem}
            maxHeight={preset === "scrollable" ? 260 : 340}
            material={material}
            tint={tint}
          >
            {preset === "scrollable" ? (
              TIMEZONES.map((region, idx) => (
                <Fragment key={region.group}>
                  {idx > 0 && <GlassSelectSeparator />}
                  <GlassSelectGroup>
                    <GlassSelectLabel>{region.group}</GlassSelectLabel>
                    {region.items.map((tz) => (
                      <GlassSelectOption
                        key={tz.value}
                        value={tz.value}
                        icon={withIcons ? SELECT_ICONS.globe : undefined}
                      >
                        {tz.label}
                      </GlassSelectOption>
                    ))}
                  </GlassSelectGroup>
                </Fragment>
              ))
            ) : preset === "plans" ? (
              <GlassSelectGroup>
                <GlassSelectLabel>Plan</GlassSelectLabel>
                {PLANS.map((plan) => (
                  <GlassSelectOption
                    key={plan.value}
                    value={plan.value}
                    icon={withIcons ? SELECT_ICONS[plan.icon] : undefined}
                    description={plan.description}
                  >
                    {plan.label}
                  </GlassSelectOption>
                ))}
              </GlassSelectGroup>
            ) : (
              <>
                <GlassSelectGroup>
                  <GlassSelectLabel>Fruits</GlassSelectLabel>
                  {FRUITS.map((fruit) => (
                    <GlassSelectOption
                      key={fruit.value}
                      value={fruit.value}
                      disabled={fruit.disabled}
                      icon={withIcons ? SELECT_ICONS[fruit.icon] : undefined}
                    >
                      {fruit.label}
                    </GlassSelectOption>
                  ))}
                </GlassSelectGroup>
                <GlassSelectSeparator />
                <GlassSelectGroup>
                  <GlassSelectLabel>Vegetables</GlassSelectLabel>
                  {VEGETABLES.map((veg) => (
                    <GlassSelectOption
                      key={veg.value}
                      value={veg.value}
                      icon={withIcons ? SELECT_ICONS.leaf : undefined}
                    >
                      {veg.label}
                    </GlassSelectOption>
                  ))}
                </GlassSelectGroup>
              </>
            )}
          </GlassSelectPopup>
        </GlassSelect>
        {invalid && (
          <span className="demo-select-error" role="alert">
            Please choose a valid option.
          </span>
        )}
      </div>
    </div>
  );
}

export function DialogDemo({ values }: DemoProps) {
  const [open, setOpen] = useState(true);
  const [interacted, setInteracted] = useState(false);
  const [status, setStatus] = useState("");
  const destructive = values.variant === "destructive";
  const direction = values.actions === "vertical" ? "vertical" : "horizontal";
  const backdropOn = values.backdrop !== "off";
  const material = values.material === "clear" ? "clear" : "regular";
  const tint = glassTint(values);

  return (
    <div className="demo-dialog-stage">
      <GlassDialog
        open={open}
        onOpenChange={(next) => {
          setInteracted(true);
          setOpen(next);
        }}
        role="alertdialog"
      >
        <div className="demo-dialog-behind" data-hidden={open ? "" : undefined}>
          <GlassDialogTrigger material={material} tint={tint} onClick={() => setInteracted(true)}>
            Show alert
          </GlassDialogTrigger>
          {status && <output className="demo-dialog-status demo-stage-dim">{status}</output>}
        </div>
        <GlassDialogPopup
          contained
          autoFocus={interacted}
          backdrop={backdropOn}
          material={material}
          tint={tint}
        >
          <GlassDialogTitle>
            {destructive ? "Delete this conversation?" : "Save this message as a draft?"}
          </GlassDialogTitle>
          <GlassDialogDescription>
            {destructive
              ? "This conversation and all of its messages will be permanently removed from your devices."
              : "This message has not been sent and contains unsaved changes. You can save it as a draft to work on later."}
          </GlassDialogDescription>
          <GlassDialogActions direction={direction}>
            <GlassDialogClose onClick={() => setStatus("Cancelled")}>Cancel</GlassDialogClose>
            <GlassDialogAction
              variant={destructive ? "destructive" : "primary"}
              onClick={() => setStatus(destructive ? "Deleted" : "Saved as draft")}
            >
              {destructive ? "Delete" : "OK"}
            </GlassDialogAction>
          </GlassDialogActions>
        </GlassDialogPopup>
      </GlassDialog>
    </div>
  );
}

export function CalloutDemo({ values }: DemoProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(true);
  const side = values.side ?? "above";

  return (
    <div className="demo-callout-wrap" data-side={side}>
      <GlassButton
        tint={glassTint(values)}
        ref={setAnchor}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
      >
        Info
      </GlassButton>
      {open && (
        <GlassCallout
          pointAt={anchor}
          tint={glassTint(values)}
          radius={22}
          className="demo-callout-panel"
        >
          <span className="demo-stage-label">
            Callouts point at what they explain, from whichever side faces it.
          </span>
        </GlassCallout>
      )}
    </div>
  );
}

export function SearchDemo({ values }: DemoProps) {
  const expandable = values.folded === "on";
  return (
    <GlassSearchField
      tint={glassTint(values)}
      key={expandable ? "folded" : "open"}
      placeholder="Search"
      expandable={expandable}
      focusRing={values.focusRing !== "off"}
      className="demo-search"
    />
  );
}

export function ComposerDemo({ values }: DemoProps) {
  const [notice, setNotice] = useState<{ readonly id: number; readonly text: string } | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  const dismiss = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    setNotice(null);
  };

  const onSend = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const text = trimmed.length > 24 ? `${trimmed.slice(0, 24)}…` : trimmed;
    setNotice({ id: Date.now(), text });
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setNotice(null);
      timer.current = null;
    }, 3000);
  };

  return (
    <div className="demo-composer-stage">
      {notice && (
        <div className="demo-notice-dock">
          <GlassNotice
            key={notice.id}
            tint={glassTint(values)}
            action={{ label: "Undo", onClick: dismiss }}
            onDismiss={dismiss}
          >
            Sent "{notice.text}"
          </GlassNotice>
        </div>
      )}
      <GlassComposer
        tint={glassTint(values)}
        placeholder="Message"
        onSend={onSend}
        className="demo-composer"
      />
    </div>
  );
}
