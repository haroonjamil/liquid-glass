// @vitest-environment node
import { renderToString } from "react-dom/server";
import { expect, test, vi } from "vite-plus/test";
import {
  GlassActionSheet,
  GlassActionSheetTrigger,
  GlassActionSheetPopup,
  GlassMorph,
  GlassPageControl,
  GlassPopover,
  GlassPopoverTrigger,
  GlassPopoverPopup,
  GlassButton,
  GlassCallout,
  GlassColorPicker,
  GlassComposer,
  GlassContextMenu,
  GlassContextMenuTrigger,
  GlassDialog,
  GlassDialogAction,
  GlassDialogActions,
  GlassDialogClose,
  GlassDialogDescription,
  GlassDialogPopup,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassGroup,
  GlassHighlight,
  GlassMenu,
  GlassMenuActions,
  GlassMenuHeading,
  GlassMenuItem,
  GlassMenuPopup,
  GlassMenuSeparator,
  GlassMenuSubmenu,
  GlassMenuSubmenuPopup,
  GlassMenuSubmenuTrigger,
  GlassMenuTrigger,
  GlassNotice,
  GlassScene,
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
  GlassToolbarSeparator,
  GlassToolbarSpacer,
  preloadGlassEngine,
} from "../src/react";

test("the search focus ring defaults on and can be disabled per field", () => {
  const html = renderToString(
    <GlassScene>
      <GlassSearchField />
      <GlassSearchField expandable focusRing={false} />
      <GlassComposer onSend={() => {}} />
    </GlassScene>,
  );
  expect(html.match(/data-lg-search-ring/g)).toHaveLength(1);
  expect(html).not.toContain("focusRing");
});

test("all exported components render cleanly under Node SSR with zero warnings", () => {
  expect(typeof window).toBe("undefined");
  expect(typeof document).toBe("undefined");

  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  const warns = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    expect(() => preloadGlassEngine()).not.toThrow();

    const html = renderToString(
      <GlassScene appearance="auto" material="regular">
        <GlassMorph expanded={false}>
          <GlassButton>Tools</GlassButton>
          <GlassButton>Draw</GlassButton>
        </GlassMorph>
        <GlassPageControl count={7} />
        <GlassPopover>
          <GlassPopoverTrigger>Settings</GlassPopoverTrigger>
          <GlassPopoverPopup aria-label="Settings" />
        </GlassPopover>
        <GlassActionSheet>
          <GlassActionSheetTrigger>Actions</GlassActionSheetTrigger>
          <GlassActionSheetPopup aria-label="Actions" />
        </GlassActionSheet>
        <GlassTabBar defaultMinimized defaultValue="one">
          <GlassTab icon="1" value="one" label="First" />
        </GlassTabBar>
        <GlassSurface>Surface</GlassSurface>
        <GlassButton tint="#007aff">Button</GlassButton>
        <GlassSlider defaultValue={40} ticks name="volume" />
        <GlassSwitch defaultChecked name="enabled" />
        <GlassSegmented defaultValue="a" kind="radio" name="mode">
          <GlassSegmentedItem value="a">One</GlassSegmentedItem>
          <GlassSegmentedItem value="b">Two</GlassSegmentedItem>
        </GlassSegmented>
        <GlassTabBar defaultValue="home">
          <GlassTab value="home" icon={<span />} label="Home" />
          <GlassTab value="search" icon={<span />} label="Search" />
        </GlassTabBar>
        <GlassToolbar>
          <GlassToolbarButton aria-label="Edit">E</GlassToolbarButton>
          <GlassToolbarSeparator />
          <GlassToolbarSpacer />
          <GlassToolbarButton aria-label="Share">S</GlassToolbarButton>
        </GlassToolbar>
        <GlassCallout>Tip</GlassCallout>
        <GlassColorPicker defaultValue="#34c759" name="accent" />
        <GlassSearchField expandable />
        <GlassComposer onSend={() => {}} />
        <GlassNotice action={{ label: "Undo", onClick: () => {} }} onDismiss={() => {}}>
          Saved
        </GlassNotice>
        <GlassGroup>
          <GlassButton>Grouped</GlassButton>
          <GlassHighlight target={null} />
        </GlassGroup>
        <GlassMenu defaultOpen>
          <GlassMenuTrigger>Open Menu</GlassMenuTrigger>
          <GlassMenuPopup>
            <GlassMenuHeading>Options</GlassMenuHeading>
            <GlassMenuItem>Copy</GlassMenuItem>
            <GlassMenuSeparator />
            <GlassMenuActions>
              <GlassMenuItem>Cut</GlassMenuItem>
            </GlassMenuActions>
            <GlassMenuSubmenu>
              <GlassMenuSubmenuTrigger>More</GlassMenuSubmenuTrigger>
              <GlassMenuSubmenuPopup>
                <GlassMenuItem>Nested</GlassMenuItem>
              </GlassMenuSubmenuPopup>
            </GlassMenuSubmenu>
          </GlassMenuPopup>
        </GlassMenu>
        <GlassContextMenu>
          <GlassContextMenuTrigger>Right click me</GlassContextMenuTrigger>
          <GlassMenuPopup>
            <GlassMenuItem>Inspect</GlassMenuItem>
          </GlassMenuPopup>
        </GlassContextMenu>
        <GlassSelect defaultValue="apple" name="fruit" required invalid>
          <GlassSelectTrigger placeholder="Pick" size="sm" />
          <GlassSelectPopup>
            <GlassSelectGroup>
              <GlassSelectLabel>Fruits</GlassSelectLabel>
              <GlassSelectOption value="apple" description="Crisp">
                Apple
              </GlassSelectOption>
              <GlassSelectSeparator />
              <GlassSelectOption value="pear">Pear</GlassSelectOption>
            </GlassSelectGroup>
          </GlassSelectPopup>
        </GlassSelect>
        <GlassDialog defaultOpen role="alertdialog">
          <GlassDialogTrigger>Open Dialog</GlassDialogTrigger>
          <GlassDialogPopup>
            <GlassDialogTitle>Save draft?</GlassDialogTitle>
            <GlassDialogDescription>Unsaved changes will be kept.</GlassDialogDescription>
            <GlassDialogActions>
              <GlassDialogClose>Cancel</GlassDialogClose>
              <GlassDialogAction variant="primary">OK</GlassDialogAction>
            </GlassDialogActions>
          </GlassDialogPopup>
        </GlassDialog>
      </GlassScene>,
    );

    expect(html).toContain("data-lg-scene");
    expect(html).toContain("Button");
    expect(html).toContain("Apple");
    expect(errors).not.toHaveBeenCalled();
    expect(warns).not.toHaveBeenCalled();
  } finally {
    errors.mockRestore();
    warns.mockRestore();
  }
});
