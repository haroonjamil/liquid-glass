<a href="https://moerat.dev/liquid-glass">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset=".github/assets/overview.webp">
    <img src=".github/assets/launch.webp" width="100%" alt="Try Liquid Glass controls over photos of dunes, forests and the coast">
  </picture>
</a>

# Liquid Glass

[![npm](https://img.shields.io/npm/v/@moerat/liquid-glass)](https://www.npmjs.com/package/@moerat/liquid-glass)
[![license](https://img.shields.io/npm/l/@moerat/liquid-glass)](LICENSE)

Liquid Glass recreates the look and feel of iOS controls on the web. Use the React
components or add glass to your own HTML with the JavaScript API.

In the [tab bar demo](https://moerat.dev/liquid-glass/tab-bar), drag the selected tab
slowly across the others. Watch the letters bend as the glass passes over them. Pull past
the last tab and the whole bar stretches, then springs back when you let go.

[Browse the demos](https://moerat.dev/liquid-glass) · [API reference](packages/liquid-glass/README.md) · [Changelog](CHANGELOG.md)

## Install

```sh
npm install @moerat/liquid-glass
```

The components need React 19 or later. They come with their own styles, and you don't need
to change your bundler settings. If you're working without React, start with
[`createGlassScene`](packages/liquid-glass/README.md#vanilla).

## Add a glass button

Put the button and the content behind it in the same `GlassScene`. For a photo editor,
that means wrapping the photo along with the toolbar. If you wrap just the toolbar,
the glass can't see the photo.

```tsx
import { GlassButton, GlassScene, GlassSurface } from "@moerat/liquid-glass/react";

export function App() {
  return (
    <GlassScene appearance="auto">
      <main>Your page</main>
      <GlassSurface radius="capsule" floating>
        <GlassButton onClick={() => alert("Saved")}>Save</GlassButton>
      </GlassSurface>
    </GlassScene>
  );
}
```

`GlassSurface` gives the Save button a floating, pill-shaped background. By default,
the glass softens what's behind it. To keep the details sharp up to the curved edge,
add `material="clear"` to the surface. [Compare both materials over a photo](https://moerat.dev/liquid-glass/materials).

## Components

Open a demo to play with the controls. Switch to **Code** to copy the example with your settings.

<table>
  <tr>
    <td width="50%"><a href="https://moerat.dev/liquid-glass/tab-bar"><img src=".github/assets/tab-bar.webp" alt="A lens magnifies the selected tab"><br>Tab bar</a></td>
    <td width="50%"><a href="https://moerat.dev/liquid-glass/slider"><img src=".github/assets/slider.webp" alt="The slider thumb turns into a clear lens as you drag"><br>Slider</a></td>
  </tr>
  <tr>
    <td><a href="https://moerat.dev/liquid-glass/dialog"><img src=".github/assets/dialog.webp" alt="A glass dialog with Cancel and OK buttons"><br>Dialog</a></td>
    <td><a href="https://moerat.dev/liquid-glass/select"><img src=".github/assets/select.webp" alt="An open menu of fruits and vegetables"><br>Select</a></td>
  </tr>
</table>

<details>
<summary>Components by category</summary>

| Group       | Components                                                                                                        |
| ----------- | ----------------------------------------------------------------------------------------------------------------- |
| Foundations | `GlassScene`, `GlassSurface`, `GlassGroup`, `GlassMorph`, `GlassHighlight`                                        |
| Controls    | `GlassButton`, `GlassSwitch`, `GlassSlider`, `GlassSegmented`, `GlassPageControl`, `GlassColorPicker`             |
| Bars        | `GlassToolbar`, `GlassTabBar`                                                                                     |
| Overlays    | `GlassMenu`, `GlassContextMenu`, `GlassSelect`, `GlassDialog`, `GlassActionSheet`, `GlassPopover`, `GlassCallout` |
| Fields      | `GlassSearchField`, `GlassComposer`, `GlassNotice`                                                                |

</details>

## How it works

When you drag a slider across a photo, the thumb acts like a tiny lens. To draw it,
`GlassScene` sends a description of the page to a web worker. The worker uses WebGL2 to
redraw the photo and bend it around the edges of the thumb. The same renderer handles
frost and reflections without relying on `backdrop-filter` or SVG filters.

Your text, buttons and inputs stay in the DOM, so keyboard navigation and screen readers
still work. If someone prefers reduced motion, the controls skip the spring and stretch.
Browsers that [can't run the renderer](packages/liquid-glass/README.md#browser-support)
show a translucent CSS background instead.

## Run the demos locally

From the root of the repo, run `bun install` and `bun run dev` with [Bun](https://bun.sh).

```sh
bun install
bun run dev    # component docs and previews
bun run test   # unit tests
bun run check  # format, lint and types
bun run build  # library and site
```

The demos and docs live in [`apps/site`](apps/site). If you want to see how a control
works, you'll find its source in [`packages/liquid-glass`](packages/liquid-glass).

## Credits

Liquid Glass builds on the renderer from [Glass HQ's Liquid Glass](https://github.com/Glass-HQ/liquid-glass)
and is released under the [MIT license](LICENSE).

The control motion and glass optics adapt work by ktiays in
[UiUi](https://github.com/ktiays/UiUi), [Respring](https://github.com/ktiays/Respring)
and [IPR](https://github.com/ktiays/IPR). See the [source comparison](packages/liquid-glass/UIUI.md)
for the reference versions, tests and remaining differences.
