import { TONE_FADE_S } from "../core/tone";

/**
 * The library's only CSS, injected once per document, first in <head>.
 *
 * Two parts:
 * - Machinery (unlayered): canvas placement, isolation and the invisible iOS helpers. Apps have
 *   no reason to restyle these, and an app rule that did (a layered `canvas { position: ... }`
 *   reset) would break drawing, so they stay out of any layer.
 * - Everything else, in `@layer liquid-glass`. A page that declares that layer itself (for
 *   example `@layer reset, liquid-glass, app;`, so its reset sits below the library's defaults)
 *   keeps the place it chose. Otherwise the sheet goes first in the document, so the layer is
 *   declared before any app layer and has the lowest priority: every app rule wins over it,
 *   whatever its specificity. The look can also be tuned with the `--lg-*` custom properties
 *   read below, set anywhere up the tree.
 *
 * Glass whose tone flipped against the app's appearance (small regular glass over light content
 * in dark mode, clear glass over a photo in light mode) gives its own text the tone's color
 * (`--lg-label-light`, `--lg-label-dark`). The color was chosen for the app's appearance and no longer reads, so it is
 * `!important` (a `button { color: inherit }` reset would otherwise keep it); descendants with a
 * color of their own keep it, and the variables, `adaptive: false` or `[data-lg-tone]` rules
 * are the ways to change it.
 *
 * The tab bar owns its tabs' measure: their icons are drawn at `--lg-tab-icon-size` and the
 * selected tab takes `--lg-tab-selected-color` when set (neutral otherwise), `!important` too, so an app's `.icon { width }`
 * or `button { color: inherit }` can't shrink or bleach them; the variables are the way to change
 * them.
 *
 * Hidden labels (`[data-lg-labels]`, where the worker draws the text in the glass) must win over
 * any app `color`, so they are `!important` inside the layer. Important declarations reverse the
 * layer order: important rules in the first-declared layer beat important rules in later layers
 * and unlayered ones, and any important rule beats normal ones, so only an inline `!important`
 * style can show those labels again. Unlayered, an app's layered `!important` would beat them.
 */

export const boostClass = "lg-boost";
export const boostPacerClass = "lg-boost-pacer";
export const boostMarkClass = "lg-boost-mark";
export const padClass = "lg-pad";
export const padScrollerClass = "lg-pad-scroller";
export const tripwireClass = "lg-tripwire";
export const freshClass = "lg-fresh";

const css = `
[data-lg-canvas]{position:absolute;display:block;z-index:-1;pointer-events:none;margin:0;padding:0;border:0;max-width:none;max-height:none;background:none}
[data-lg-surface]{isolation:isolate}
[data-lg-fallback]>[data-lg-canvas]{display:none}
.${boostClass}{position:fixed;top:0;left:0;width:1px;height:1px;pointer-events:none}
.${boostPacerClass}{position:absolute;top:0;left:0;width:8px;height:8px;overflow:scroll;scrollbar-width:none;pointer-events:none}
.${boostPacerClass}::-webkit-scrollbar{display:none}
.${boostPacerClass}>*{visibility:hidden}
.${boostMarkClass}{position:absolute;top:0;left:0;width:1px;height:1px;pointer-events:none;background:color-mix(in srgb,currentColor 1%,transparent);animation:lg-rate 1s linear infinite}
@keyframes lg-rate{to{transform:translateX(1px)}}
.${freshClass}{position:fixed;top:0;left:0;width:1px;height:1px;pointer-events:none;animation:lg-scroll-fresh linear both;animation-timeline:scroll(root)}
@keyframes lg-scroll-fresh{from,to{outline-color:transparent}}
.${tripwireClass}{position:absolute;left:0;width:1px;pointer-events:none;opacity:0;contain:strict}
.${padClass}{position:absolute;inset:0;z-index:1;overflow:hidden;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.${padScrollerClass}{position:absolute;top:0;left:0;transform-origin:0 0;overflow:scroll;overscroll-behavior:contain;touch-action:pan-x pan-y;-webkit-overflow-scrolling:touch;scrollbar-width:none}
.${padScrollerClass}::-webkit-scrollbar{display:none}
.${padScrollerClass}>*{visibility:hidden}
@layer liquid-glass{
[data-lg-labels],[data-lg-labels] *{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;text-decoration-color:transparent!important}
[data-lg-labels] svg,[data-lg-labels] svg *{fill:transparent!important;stroke:transparent!important}
[data-lg-labels] :is(img,picture,video){opacity:0!important}
:where([data-lg-fallback]){background-color:var(--lg-fallback-light,rgb(250 250 252 / .78))}
:where([data-lg-fallback][data-lg-appearance=dark]){background-color:var(--lg-fallback-dark,rgb(44 44 46 / .78))}
:where([data-lg-button]){-webkit-appearance:none;appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:var(--lg-button-gap,4px);box-sizing:border-box;min-height:var(--lg-button-height,28px);padding:0 var(--lg-button-padding,10px);margin:0;border:0;border-radius:var(--lg-button-radius,999px);background:none;color:inherit;font:inherit;line-height:1.2;white-space:nowrap;cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
:where([data-lg-button]):disabled{cursor:default;opacity:var(--lg-disabled-opacity,.45)}
@keyframes lg-enter{from{opacity:0;transform:translateY(-12px) scale(.93)}}
@media (prefers-reduced-motion:no-preference){
 :where([data-lg-scene] [data-lg-enter]:not([data-lg-entered],[data-lg-fallback])){opacity:.001}
 :where([data-lg-enter]:is([data-lg-entered],[data-lg-fallback])){animation:lg-enter 360ms cubic-bezier(.2,.8,.2,1)}
}
:where([data-lg-field],[data-lg-notice]){display:flex;align-items:center;gap:8px;box-sizing:border-box;min-width:0;min-height:46px;padding:5px 6px 5px 16px;border-radius:999px}
:where([data-lg-field]>svg){opacity:.7;flex:none}
:where([data-lg-expand]){padding-left:5px}
:where([data-lg-expand=false]){pointer-events:none}
:where([data-lg-expand=false])>button{pointer-events:auto}
:where([data-lg-expand=false])>input{opacity:0}
:where([data-lg-expand=false][data-lg-fallback]){clip-path:circle(23px at 23px 50%)}
@media (prefers-reduced-motion:no-preference){
 :where([data-lg-expand=true])>input{transition:opacity 140ms ease-out 90ms}
 :where([data-lg-expand=true]:has(input:focus-visible)){animation:lg-search-focus 240ms}
}
@keyframes lg-search-focus{from,70%{outline-color:transparent}}
:where([data-lg-field]>input){appearance:none;min-width:0;flex:1;background:transparent;border:0;padding:0;outline:none;color:inherit;font:inherit;font-size:16px;line-height:1.4}
:where([data-lg-field]>input)::placeholder{color:currentColor;opacity:.65}
:where([data-lg-field]>input)::-webkit-search-cancel-button{appearance:none}
:where([data-lg-field]:has(input:focus-visible),[data-lg-field]>button:focus-visible,[data-lg-notice]>button:focus-visible){outline:var(--lg-focus-ring,2px solid Highlight);outline-offset:2px}
:where([data-lg-field],[data-lg-notice])>button{display:inline-flex;align-items:center;justify-content:center;flex:none;min-width:36px;min-height:36px;border:none;border-radius:999px;padding:0 6px;color:inherit;font:inherit;font-weight:600;background:none;cursor:pointer;touch-action:manipulation}
:where([data-lg-field])>button[data-lg-send]{background:var(--lg-send,#007aff);color:white}
:where([data-lg-field],[data-lg-notice])>button:disabled{opacity:.45;cursor:default}
:where([data-lg-field],[data-lg-notice])>button:active:not(:disabled){opacity:.7}
:where([data-lg-notice]){border-radius:22px;font-size:14px}
:where([data-lg-notice])>output{flex:1;overflow-wrap:anywhere}
:where([data-lg-connection]){box-sizing:border-box;display:flex;gap:12px;align-items:center;width:min(100%,360px);padding:10px 12px 10px 20px;border-radius:999px;color:white;font-size:15px;line-height:1.35;text-align:center}
:where([data-lg-connection])>span:first-of-type{flex:1;min-width:0}
:where([data-lg-connection]) strong,:where([data-lg-connection]) strong+span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
:where([data-lg-connection]) strong+span{opacity:.76;font-size:14px}
:where([data-lg-battery]){position:relative;display:grid;place-items:center;width:44px;height:44px;font-size:13px;font-weight:650;font-variant-numeric:tabular-nums}
:where([data-lg-battery]) svg{position:absolute;inset:0;width:100%}
:where([data-lg-button]):focus-visible{outline:var(--lg-focus-ring,2px solid Highlight);outline-offset:2px}
:where([data-lg-fps]){position:relative;display:inline-flex;vertical-align:middle;direction:ltr;--lg-mono:ui-monospace,"SFMono-Regular",Consolas,monospace;font-variant-numeric:tabular-nums}
:where([data-lg-fps]>[data-lg-button]){min-width:112px;height:36px;padding:0 12px;gap:10px}
:where([data-lg-fps]>[data-lg-button][aria-expanded=true])::after{content:"";position:absolute;inset:0;border-radius:inherit;background:rgb(255 255 255 / .12);pointer-events:none}
:where([data-lg-fps]>[data-lg-button]>span:last-child){min-width:7ch;text-align:right;font:500 12px/1 var(--lg-mono);letter-spacing:-.02em}
:where([data-lg-fps]>[data-lg-tone=dark],[data-lg-fps]>[data-lg-appearance=dark]:not([data-lg-tone])){color:var(--lg-label-dark,#fff)!important}
:where([data-lg-fps]>[data-lg-tone=light],[data-lg-fps]>[data-lg-appearance=light]:not([data-lg-tone])){color:var(--lg-label-light,#111)!important}
:where([data-lg-fps-panel]){position:absolute;z-index:1;top:calc(100% + 13px);translate:-50% 0;display:grid;box-sizing:border-box;width:min(264px,100vw - 24px);padding:16px;border-radius:22px;font:400 13px/18px system-ui,sans-serif;letter-spacing:-.015em;text-align:left;transition:opacity .16s,scale .25s cubic-bezier(.2,.8,.25,1)}
:where([data-lg-fps-panel][aria-hidden=true]){opacity:0;scale:.7;pointer-events:none;transition-duration:.15s}
@starting-style{:where([data-lg-fps-panel]){opacity:0;scale:.7}}
:where([data-lg-fps-panel][data-above]){top:auto;bottom:calc(100% + 13px)}
:where([data-lg-fps-panel]>strong){font-size:14px;line-height:20px;font-weight:600}
:where([data-lg-fps-note]){margin-top:4px;opacity:.76}
:where([data-lg-fps-bars]){display:flex;align-items:flex-end;justify-content:space-between;height:38px;margin-block:26px 8px}
:where([data-lg-fps-bars]>span){display:block;width:4px;min-height:2px;border-radius:3px;background:currentColor}
:where([data-lg-fps-bars=mini]){width:34px;height:10px;margin:0}
:where([data-lg-fps-bars=mini]>span){width:2px}
:where([data-lg-fps-axis]){display:flex;justify-content:space-between;font:11px/14px var(--lg-mono);opacity:.72}
:where([data-lg-fps-stats]){display:grid;margin-top:14px;font:12px/20px var(--lg-mono)}
:where([data-lg-fps-stats]>span+span){opacity:.76}
@media(prefers-reduced-motion:reduce){:where([data-lg-fps-panel]){transition:none}}
:where([data-lg-segmented]){display:inline-flex;align-items:stretch;box-sizing:border-box;padding:var(--lg-segmented-padding,3px);border-radius:var(--lg-segmented-radius,999px);-webkit-tap-highlight-color:transparent;touch-action:pan-y}
:where([data-lg-segment]){display:inline-flex;align-items:center;justify-content:center;gap:var(--lg-segment-gap,6px);flex:1 1 0;min-width:0;min-height:var(--lg-segment-height,26px);box-sizing:border-box;padding:0 var(--lg-segment-padding,10px);margin:0;border:0;border-radius:999px;background:none;color:inherit;font:inherit;cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;outline-offset:-3px}
:where([data-lg-segment]):disabled{cursor:default;opacity:var(--lg-disabled-opacity,.45)}
:where([data-lg-switch]){position:relative;display:inline-block;flex:none;box-sizing:border-box;width:var(--lg-switch-width,54px);height:var(--lg-switch-height,24px);padding:0;margin:0;border:0;border-radius:999px;background:var(--lg-switch-off,rgb(120 120 128 / .32));transition:background-color .2s ease-in-out;cursor:pointer;vertical-align:middle;-webkit-tap-highlight-color:transparent;touch-action:pan-y}
:where([data-lg-switch][data-lg-on]){background:var(--lg-switch-on,#8e8e93)}
:where([data-lg-switch]){background-image:linear-gradient(rgb(255 255 255 / calc(.1 * var(--lg-switch-held,0))),rgb(255 255 255 / calc(.1 * var(--lg-switch-held,0))))}
:where([data-lg-switch]):disabled{opacity:var(--lg-disabled-opacity,.45);cursor:default}
:where([data-lg-switch]):focus-visible{outline:var(--lg-focus-ring,2px solid Highlight);outline-offset:2px}
:where([data-lg-switch-thumb]){position:absolute;top:var(--lg-switch-inset,2px);inset-inline-start:var(--lg-switch-inset,2px);width:var(--lg-switch-thumb-width,32px);height:calc(100% - 2 * var(--lg-switch-inset,2px));border-radius:999px;pointer-events:none}
:where([data-lg-thumb-face]){position:absolute;inset:0;border-radius:inherit;background:#fff;box-shadow:var(--lg-thumb-shadow,0 1px 2px rgb(0 0 0 / .1),0 3px 12px rgb(0 0 0 / .1));pointer-events:none}
:where([data-lg-switch-thumb]>[data-lg-thumb-face]){background:var(--lg-switch-thumb,#fff)}
:where([data-lg-slider]){position:relative;display:block;box-sizing:border-box;min-width:80px;height:var(--lg-slider-height,28px);-webkit-tap-highlight-color:transparent;touch-action:pan-y;-webkit-user-select:none;user-select:none}
:where([data-lg-slider][data-disabled]){opacity:var(--lg-disabled-opacity,.45)}
:where([data-lg-slider-track]){position:absolute;inset-inline:0;top:0;bottom:0;height:var(--lg-slider-track-height,6px);margin-block:auto;border-radius:999px;background:var(--lg-slider-track,rgb(120 120 128 / .2));overflow:hidden;pointer-events:none}
:where([data-lg-slider-fill]){height:100%;background:var(--lg-slider-fill,#8e8e93);border-radius:inherit}
:where([data-lg-slider-rail]){position:absolute;top:0;bottom:0;inset-inline:calc(var(--lg-slider-thumb-width,20px) / 2);pointer-events:none}
:where([data-lg-slider-thumb]){position:absolute;top:0;bottom:0;width:var(--lg-slider-thumb-width,20px);height:var(--lg-slider-thumb-height,16px);margin-block:auto;margin-inline-start:calc(var(--lg-slider-thumb-width,20px) / -2);border-radius:999px;cursor:grab;pointer-events:auto}
:where([data-lg-slider-thumb]>[data-lg-thumb-face]){background:var(--lg-slider-thumb,#fff)}
:where([data-lg-slider-ticks]){position:absolute;inset-inline:calc(var(--lg-slider-thumb-width,20px) / 2 - 1px);top:calc(50% + 7px);display:flex;justify-content:space-between;pointer-events:none}
:where([data-lg-slider-ticks]>span){width:2px;height:2px;border-radius:50%;background:currentColor;opacity:.5}
:where([data-lg-slider-thumb]):focus-visible{outline:var(--lg-focus-ring,2px solid Highlight);outline-offset:2px}
:where([data-lg-toolbar]){display:inline-flex;align-items:center;gap:var(--lg-toolbar-gap,4px);box-sizing:border-box;padding:var(--lg-toolbar-padding,3px);border-radius:999px;--icon-size:14px}
:where([data-lg-toolbar][data-orientation=vertical]){flex-direction:column}
:where([data-lg-toolbar-item]){-webkit-appearance:none;appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;box-sizing:border-box;min-width:var(--lg-toolbar-item-size,22px);height:var(--lg-toolbar-item-size,22px);padding:0 var(--lg-toolbar-item-padding,0px);margin:0;border:0;border-radius:999px;background:none;color:inherit;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;outline-offset:-2px}
:where([data-lg-toolbar-item][aria-pressed=true]){background:color-mix(in srgb,currentColor 12%,transparent)}
:where([data-lg-toolbar-item]>svg){width:14px;height:14px}
:where([data-lg-toolbar-item]):disabled{cursor:default;opacity:var(--lg-disabled-opacity,.45)}
:where([data-lg-toolbar-spacer]){flex:1 0 var(--lg-toolbar-space,8px);align-self:stretch;pointer-events:none}
:where([data-lg-toolbar-spacer][data-sizing=fixed]){flex-grow:0}
:where([data-lg-toolbar-separator]){flex:none;align-self:stretch;width:1px;margin:5px 2px;background:currentColor;opacity:.14}
:where([data-lg-tabbar]){--lg-segmented-padding:4px;--lg-segment-height:50px;--lg-segment-padding:2px;--lg-segment-gap:0px;width:calc(var(--lg-tab-count,5) * var(--lg-tab-width,104px) + 8px);max-width:100%;font-size:10px;font-weight:600;letter-spacing:.01em}
:where([data-lg-tab]){flex:1 1 0;min-width:0;flex-direction:column;gap:var(--lg-tab-gap,1px);padding-top:1px}
[data-lg-tab][aria-selected=true]:not([data-lg-labels] *){color:var(--lg-tab-selected-color,inherit)!important}
:where([data-lg-tab-icon]){display:inline-flex;align-items:center;justify-content:center;flex:none;width:var(--lg-tab-icon-size,28px);height:var(--lg-tab-icon-size,28px);--icon-size:var(--lg-tab-icon-size,28px)}
[data-lg-tab-icon]>:is(svg,img){width:100%!important;height:100%!important;max-width:none!important}
:where([data-lg-tab-icon]>img){border-radius:50%;object-fit:cover}
:where([data-lg-tab-label]){max-width:100%;overflow:hidden;text-overflow:ellipsis;line-height:12px;white-space:nowrap}
:where([data-lg-menu-popup]){display:flex;flex-direction:column;box-sizing:border-box;min-width:var(--lg-menu-width,128px);padding:var(--lg-menu-padding,4px);outline:none;font-size:12px;line-height:16px}
:where([data-lg-menu-content]){min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none}
:where([data-lg-menu-content])::-webkit-scrollbar{display:none}
:where([data-lg-menu-popup]>*:not([data-lg-canvas])){opacity:var(--lg-menu-content,1)}
:where([aria-haspopup=menu]) :where(svg,img){opacity:var(--lg-menu-icon,1);scale:var(--lg-menu-icon-scale,1);translate:var(--lg-menu-icon-x,0px) var(--lg-menu-icon-y,0px)}
:where([data-lg-menu]>[data-lg-button][aria-haspopup=menu][aria-expanded=true]){position:relative;z-index:51}
:where([data-lg-menu-item]){display:flex;align-items:center;gap:8px;min-height:var(--lg-menu-row,28px);box-sizing:border-box;padding:4px var(--lg-menu-row-padding,8px);border-radius:var(--lg-menu-row-radius,8px);cursor:default;outline:none;-webkit-user-select:none;user-select:none}
:where([data-lg-menu-item][aria-disabled=true]){opacity:var(--lg-disabled-opacity,.45)}
:where([data-lg-menu-icon]){display:inline-flex;width:14px;height:14px;align-items:center;justify-content:center;flex:none}
:where([data-lg-menu-icon]>svg){width:100%;height:100%}
:where([data-lg-menu-label]){flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
:where([data-lg-menu-detail]){flex:none;text-align:end;font-size:11px;opacity:.65}
:where([data-lg-menu-subtrigger]){display:grid;grid-template-columns:minmax(0,1fr) auto 14px;gap:12px}
:where([data-lg-menu-subtrigger]>[data-lg-menu-icon]){display:none}
:where([data-lg-menu-check]){flex:none;width:14px;height:14px;margin-inline-start:auto;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
:where([role=menuitemradio],[role=menuitemcheckbox]){gap:12px}
:where([data-lg-menu-chevron]){flex:none;width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
:where([dir=rtl] [data-lg-menu-chevron]){transform:scaleX(-1)}
:where([data-lg-menu-heading]){padding:6px 8px 2px;font-size:11px;font-weight:600;opacity:.5}
:where([data-lg-menu-separator]){height:1px;margin:4px 8px;background:currentColor;opacity:.15}
:where([data-lg-color-picker]){position:relative;display:inline-block;width:var(--lg-color-wheel-size,240px);height:var(--lg-color-wheel-size,240px);-webkit-tap-highlight-color:transparent}
:where([data-lg-color-picker][data-disabled]){opacity:var(--lg-disabled-opacity,.45);pointer-events:none}
:where([data-lg-color-wheel-colors],[data-lg-color-wheel]){position:absolute;inset:0;border-radius:50%}
:where([data-lg-color-wheel-colors]){background:radial-gradient(closest-side,#fff,rgb(255 255 255 / 0)),conic-gradient(from 90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00);box-shadow:0 10px 34px rgb(0 0 0 / .1)}
:where([data-lg-color-wheel]){cursor:crosshair;touch-action:none;-webkit-user-select:none;user-select:none;outline:none}
:where([data-lg-color-wheel]):focus-visible{outline:var(--lg-focus-ring,2px solid Highlight);outline-offset:4px}
:where([data-lg-color-knob],[data-lg-color-point]){position:absolute;translate:-50% -50%;border-radius:50%;pointer-events:none}
:where([data-lg-color-knob]){width:14px;height:14px;background:var(--lg-color);box-shadow:0 0 0 2px #fff,0 1px 4px rgb(0 0 0 / .3)}
:where([data-lg-color-point]){width:6px;height:6px;background:var(--lg-color);box-shadow:0 0 0 1.5px rgb(255 255 255 / .95),0 0 0 2.5px rgb(0 0 0 / .16)}
[data-lg-surface][data-lg-appearance=dark][data-lg-tone=light]:not([data-lg-labels]){color:var(--lg-label-light,#000)!important}
[data-lg-surface][data-lg-appearance=light][data-lg-tone=dark]:not([data-lg-labels]){color:var(--lg-label-dark,#fff)!important}
[data-lg-surface][data-lg-fading]:not([data-lg-labels]){transition:color ${TONE_FADE_S}s cubic-bezier(.45,0,.55,1)!important}
}
`;

const injected = new WeakSet<Document>();

export function injectStyles(doc: Document = document): void {
  if (injected.has(doc)) return;
  injected.add(doc);
  const style = doc.createElement("style");
  style.setAttribute("data-lg-styles", "");
  style.textContent = css;
  // A layer's priority is fixed where it is first declared. If the page already placed
  // `liquid-glass`, appending keeps that place; otherwise going first makes it the lowest layer.
  if (declaresLayer(doc, "liquid-glass")) doc.head.append(style);
  else doc.head.prepend(style);
}

/** Whether any stylesheet the page can read already declares the named cascade layer. */
function declaresLayer(doc: Document, name: string): boolean {
  const visit = (rules: CSSRuleList): boolean => {
    for (const rule of rules) {
      if (rule instanceof CSSLayerStatementRule && rule.nameList.includes(name)) return true;
      if (rule instanceof CSSLayerBlockRule && rule.name === name) return true;
    }
    return false;
  };
  for (const sheet of doc.styleSheets) {
    try {
      if (visit(sheet.cssRules)) return true;
    } catch {
      // A cross-origin sheet's rules can't be read; it can't be the page's declaration we need.
    }
  }
  return false;
}
