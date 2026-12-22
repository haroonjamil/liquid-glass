# Changelog

## Unreleased

- Glass on iPhone and iPad keeps an even 60 Hz instead of trying for 120.
- On iOS the page keeps its canvases and the worker sends it one picture per frame. WebKit copied
  every canvas handed to a worker each time the page scrolled, which was over half of all the work
  a scrolling page of glass gave an iPhone. During 20 seconds of scrolling on an iPhone 15 Pro, the
  Photos example went from 13 to 19 frames of glass a second to 52, and Music from 23 to 30 to 57.
- Canvases on iOS are up to four times smaller: a wide shadow has a small canvas of its own, and
  the room to be pulled around in is there only while a control is pulled.
- Glass on iOS stays as sharp while it moves as it is at rest.
- Glass that scrolls along with what is behind it is no longer redrawn, and neither are the labels
  of glass that stays put. Resizing the viewport as a phone's toolbars fold away redraws only the
  glass at its edge.
- After a late frame on iOS the next one is no longer skipped.
- Labels and knobs on iOS set off together with their glass, not a frame before it.
- The next frame waits for the GPU to finish the last, so glass no longer trails behind the finger
  on a GPU that can't keep up.
- Pages full of pictures scroll far more smoothly under glass: only the pictures the glass can see
  are drawn, from several atlas pages at once, and WebGL state that did not change is no longer
  sent again. Scrolling the Photos example takes about a tenth of the WebGL calls per frame.
- Wholly transparent glass, waiting to be faded in, no longer costs as much as glass that shows.
- Glass near other glass no longer gets a backdrop of its own because of the empty room around it.
- Fewer and cheaper frost and glass passes, above all for menus and popovers while they open, and
  less page work per frame while a slider is dragged.
- Opening a menu, select or popover no longer renders its items twice.
- Added `weight` to `GlassSlider` and its demo to control how closely the thumb follows a drag.
- Pressed buttons stay above their neighbors through release. Focus rings follow the glass.
  The button demo now shows how to merge nearby buttons with `GlassGroup`.
- Removed page blur and dimming when hovering over the component sidebar.
- Added an opt-in FPS readout to demo previews and per-surface worker redraw timestamps
  via `scene.telemetry.subscribeFrames()`.
- Restored the liquid morph on iOS for menus, selects and popovers with `replaceTrigger`.
  Only the glass moves: labels and controls fade in where they are, clipped to the glass frames
  reported by the worker. Standard popovers open the same way, as live glass growing from the
  trigger with its tip, and so do submenus and centered dialogs. Action sheets slide as a
  Web Animation.
- Folding tab labels now use a single set of keyframes on iOS. The demo measures the
  bar separately for minimize, expand and touch input.
- Late iOS input samples run without waiting for another timer. The worker releases
  oversized buffers sooner when a small control follows a large panel.
- Added `GlassMorph`, `GlassPageControl`, `GlassPopover` and `GlassActionSheet`.
- Added manual and scroll-driven minimization to `GlassTabBar`.
- Extended high-refresh iOS input to page controls and the color wheel. Switches and sliders
  now draw their moving lenses on fixed canvases. Desktop Safari keeps its native frame loop.
- Added `scene.glide()` for DOM motion between page paints, including press feedback
  and moving knobs on iOS.
- Made motion on iPhone more even. The hidden scroll meant to keep the display at 120 Hz held up
  the glass four times a second, so it is gone.
  Content that moves with the glass now moves in time with it.
- Fixed glass on iPhone that kept its old width for more than half a second while a wide surface
  changed size, and tab bar labels that blinked as they went into the glass. Images loaded with
  `crossorigin` are captured without decoding them an extra time on the main thread.
- `scene.glide()` takes a plan of the motion to come, which iOS plays as one animation.
- Reduced iOS layout work during menu and popover transitions. The menu under a stacked submenu is
  no longer drawn again on every frame as it steps back, nor are the controls in a popover that
  opens or moves. Slider thumbs follow touch input directly.
- Scenes inside a scaled or transformed ancestor work: menus and popovers open at their trigger and
  stay inside that ancestor, and labels in the glass are no longer cut off or left behind when the
  scale changes.
- Glass rims catch more of the color of what is near them.
- A checked item in `GlassMenuActions` sits on a tile, as on iOS, instead of having a checkmark.
- `GlassSearchField` no longer draws a focus ring by default. `focusRing` turns it on.
- A menu on a `GlassToolbar` takes in the whole piece of glass its tool is on, icons included, and
  collapses back into it as it closes. A press lifts and lights that whole piece.
- A menu opened from a trigger without glass, like the "…" of a row, springs out of it and fades
  away as it closes instead of melting back.
- The rows of a menu ride on its glass while it opens and closes, on iOS too.
- `side="auto"` on `GlassMenuPopup` opens a menu above or below, whichever has more room.
- A touch that puts a menu away no longer also clicks what is under it.
- Dark glass over black is a little lighter, as measured in iOS.
- Added an Examples tab to the site, built from these components: the iOS Photos app, the lock
  screen gallery and editor, a music player with recordings that are free to use, and the iOS
  Music app.

## 0.1.0

Initial `@moerat/liquid-glass` release.

### Highlights

- **Apple Liquid Glass controls.** Rebuilt `GlassSlider`, `GlassSwitch`, `GlassSegmented`,
  `GlassTabBar`, and `GlassButton` with optical lens refraction, chromatic dispersion, velocity
  squash/stretch, hover pills, and bouncy spring presses.
- **UIKit-style `GlassMenu` and `GlassContextMenu`.** Droplet morph opening/closing from the trigger
  or pointer, stacked and flyout submenus, horizontal action strips, subtitles, destructive items,
  concentric row rounding, and synchronized trigger face transitions.
- **`GlassSelect`.** Accessible combobox/listbox built on the floating glass panel with trigger and
  option icons, option descriptions, groups and separators, `alignItemWithTrigger`, `size="sm"`,
  `invalid` (`aria-invalid`) and `disabled` states, scrollable edge cues, and hidden form input
  support.
- **`GlassDialog`.** Floating Liquid Glass alert and confirmation dialog with concentric capsule
  action buttons (`secondary`, `primary`, `destructive`, horizontal or stacked), scene-locked spring
  animations, focus trap, Escape and backdrop dismissal.
- **Renderer fixes.** Exact painted-region tracking and kernel-aware frost caching eliminate stale
  blur bands and edge artifacts on growing floating panels. Strong explicit tints automatically flip
  label contrast.
- **Trimmed package surface.** Removed experimental `GlassProgressiveBlur`, `GlassFpsMeter`, and
  `GlassConnectionBanner` exports.

## 0.0.3

A new engine. Every glass surface is now drawn by one WebGL2 renderer in a worker, from a copy of
the page it captures itself: no `backdrop-filter` and no SVG filters, so glass looks the same in
Chrome, Safari, Firefox and Electron, and moves at the display's rate, up to 120 Hz on iPhone.

### New

- `GlassTabBar` and `GlassTab`: a floating tab bar whose selection lifts into a lens you can drag.
- `GlassSegmented` and `GlassSegmentedItem`: a segmented control.
- `GlassGroup`: glass inside it is drawn as one piece, so neighbours melt together as they near.
- `GlassColorPicker`: a hue and saturation wheel whose knob lifts into a lens while dragged.
- `GlassHighlight`: a pill inside a surface that follows a target, like the row under the pointer.
- `GlassToolbarSeparator`, and `GlassToolbarSpacer` is fixed or flexible.
- Menus morph out of their button and back into it. They render over the whole page, stay inside
  the window, scroll when long, and jump to a row as you type its first letters.
- `GlassContextMenu` and `GlassContextMenuTrigger`: the same menu, opened at the pointer.
- `specular`: the glass's highlights turn toward the pointer, or with the device's tilt. Off by
  default.
- `tintAmount` on the scene: regular glass from clear to tinted.
- Glass adapts to what is behind it, so labels on it stay readable (`adaptive`, `useGlassTone`).
  It changes calmly: only when the change would show, after the content has called for it for a
  moment, and with a half-second fade of the glass, its dimming and its labels, never a cut.
  Glass sitting close together (a bar and the buttons beside it) adapts as one group.
- `GlassProgressiveBlur`: wrap a scroller in it (or use `page`, for the window's edges), and what
  scrolls blurs more and more towards the edges given (`top`, `right`, `bottom`, `left`, in px or
  any CSS length), up to `max` (64 px). The browser draws it: five `backdrop-filter` layers, each
  blurring twice as much and masked to a shorter eased reach, so it stays in step with scrolling.
  The layers see only what is inside it, never the surface behind, so a see-through surface keeps
  its tint up to the edge and nothing shows until something scrolls under it. It needs no
  `GlassScene`.
- `preloadGlassEngine()` loads the engine, and starts its renderer on its WebGL context and
  shaders, before any scene needs them. A scene that mounts once the engine is there draws its
  surfaces in the same commit, and its first frame is drawn at once rather than on the next one.
- `scene.drawn()` resolves once every visible surface's glass is on screen and settled, so an app
  can keep a window hidden until its first frame shows its glass.
- Glass far apart no longer repaints or frosts the page between it. A bar at the top and one at
  the bottom of a long page each keep their own part of the backdrop.
- The texture atlas starts small, grows as it fills, and gives pages back once content that
  scrolled away has left them mostly empty. Scrolling a long page under glass no longer holds
  hundreds of megabytes of GPU memory.
- Every surface that changed in a frame is drawn into the renderer's canvas in one pass, after
  all the backdrops and frost it needs. Drawing them one by one, with frost and measurements in
  between, started a new GPU pass on the canvas for each. Content scrolling under several glass
  surfaces costs about 40% less of the GPU process's time.
- Readings of what is behind glass are spaced out, so glass that redraws every frame doesn't
  wait on the GPU every frame.

### Breaking changes

- `GlassProgressiveBlur` is rebuilt from scratch (see above): it wraps the scroller it softens
  instead of lying over or beside it. `edge`, `tint` and `scroller` are gone, replaced by the
  `top`, `right`, `bottom` and `left` band sizes and the children; `max` defaults to 64 px.
  `GlassBlurEdges`, `progressiveBlurMask` and `replace` are gone.

- `GlassTabBar` takes iOS 26's measures and owns them: a 58 px bar of regular glass, 28 px icons
  and 10 px labels that app styles can't override (tune them with `--lg-tab-width`,
  `--lg-tab-icon-size` and `--lg-tab-selected-color`). Tabs ask for 104 px each and shrink evenly
  to fit, so any number of tabs fits a phone; there is no 100 px minimum anymore.

- React components come from `@glass-sdk/liquid-glass/react`; the root entry is the scene for
  plain JavaScript (`createGlassScene`). The `/core`, `/dom`, `/gpu` and `/styles.css` entry
  points are gone, and there is no stylesheet to import: the library injects its own.
- `GlassMenuContent` is now `GlassMenuPopup`, and `GlassMenuSubmenuContent` is
  `GlassMenuSubmenuPopup`.
- `GlassTabs*` are replaced by `GlassTabBar` and `GlassSegmented`, and `GlassShapeContainer` by
  `GlassGroup`.
- `GlassContent`, `GlassScrollEdges`, `GlassCorner`, `GlassForeground`, `GlassMotion`,
  `GlassShape`, `GlassToolbarGroup`, `GlassToolbarLink`, the menu's checkbox, radio and group
  items, and the `lens` material are gone.
- Components keep their names but not all their props; see the README.
