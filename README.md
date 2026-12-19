# Liquid Glass

Liquid Glass components for React and the web. Glass bends, frosts and catches light from the page
behind it, and it stretches and springs when you press or drag it.

[![npm](https://img.shields.io/npm/v/@moerat/liquid-glass)](https://www.npmjs.com/package/@moerat/liquid-glass)
[![license](https://img.shields.io/npm/l/@moerat/liquid-glass)](LICENSE)

![A glass panel with a switch, a slider and a segmented control over a photo of sand dunes](.github/assets/overview.webp)

## Install

```sh
npm install @moerat/liquid-glass
```

The components need React 19. The core also works without React.

## Use it

Wrap your app in a `GlassScene`. Glass refracts whatever is inside the scene.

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

There is nothing to configure in your bundler, and the styles come with the components. The
[full documentation](packages/liquid-glass/README.md) covers every component, styling property and
option, plus use without React.

## Components

|                                                                                                                        |                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| ![A tab bar whose selected tab is magnified by a glass lens while dragged](.github/assets/tab-bar.webp)<br>**Tab bar** | ![A slider whose thumb has turned into a clear lens while dragged](.github/assets/slider.webp)<br>**Slider** |
| ![A glass dialog with Cancel and OK buttons over a colorful backdrop](.github/assets/dialog.webp)<br>**Dialog**        | ![An open glass select listing fruits and vegetables](.github/assets/select.webp)<br>**Select**              |

- **Foundations:** `GlassScene`, `GlassSurface`, `GlassGroup`, `GlassMorph`, `GlassHighlight`
- **Controls:** `GlassButton`, `GlassSwitch`, `GlassSlider`, `GlassSegmented`, `GlassPageControl`, `GlassColorPicker`
- **Bars:** `GlassToolbar`, `GlassTabBar`
- **Overlays:** `GlassMenu`, `GlassContextMenu`, `GlassSelect`, `GlassDialog`, `GlassActionSheet`, `GlassPopover`, `GlassCallout`
- **Fields:** `GlassSearchField`, `GlassComposer`, `GlassNotice`

## How it works

The library copies the page behind the glass into a WebGL2 renderer running in a worker, then draws
every glass surface there. It doesn't use `backdrop-filter` or SVG filters, so the glass isn't
tied to one browser's support for them. Your text, buttons and inputs stay real HTML, so keyboards
and screen readers work as usual. Motion respects the reduced motion setting.

## Development

You need [Bun](https://bun.sh).

```sh
bun install
bun run dev    # component docs and previews
bun run test   # unit tests
bun run check  # format, lint and types
bun run build  # library and site
```

| Folder                                           | Contents                                   |
| ------------------------------------------------ | ------------------------------------------ |
| [`packages/liquid-glass`](packages/liquid-glass) | The library published to npm               |
| [`apps/site`](apps/site)                         | The site with the component docs and demos |

Changes are listed in the [changelog](CHANGELOG.md).

## Credits

Built on the renderer from [Glass HQ's Liquid Glass](https://github.com/Glass-HQ/liquid-glass).
Released under the [MIT license](LICENSE).
