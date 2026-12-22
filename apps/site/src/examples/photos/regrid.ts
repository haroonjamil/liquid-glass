import { flushSync } from "react-dom";
import { fastFor } from "../../rate";
import { springCss } from "../spring";

const ZOOM = springCss({ damping: 1, response: 0.42 });

/**
 * Change how many photos a row holds, keeping the photo in the middle of the page where it is.
 * The old rows grow or shrink into the size of the new ones while the two cross-fade, as when
 * the Library is pinched.
 */
export function regrid(page: HTMLElement, change: () => void): void {
  const grid = page.querySelector<HTMLElement>(".ph-grid");
  if (!grid) return change();
  const middle = page.scrollTop + page.clientHeight / 2;
  const cells = [...grid.children] as HTMLElement[];
  const inView = (cell: HTMLElement) =>
    cell.offsetTop + cell.offsetHeight > page.scrollTop - 40 &&
    cell.offsetTop < page.scrollTop + page.clientHeight + 40;
  const centre = (cell: HTMLElement) => cell.offsetTop + cell.offsetHeight / 2;
  const seen = cells.filter(inView);
  const anchor = seen.reduce<HTMLElement | undefined>((best, cell) => {
    const far = (c: HTMLElement) =>
      Math.hypot(centre(c) - middle, c.offsetLeft + c.offsetWidth / 2 - page.clientWidth / 2);
    return !best || far(cell) < far(best) ? cell : best;
  }, undefined);
  if (!anchor) return change();
  const atEnd = page.scrollHeight - page.clientHeight - page.scrollTop < 2;
  const before = {
    x: anchor.offsetLeft + anchor.offsetWidth / 2,
    y: centre(anchor) - page.scrollTop,
    size: anchor.offsetWidth,
  };

  const ghost = document.createElement("div");
  ghost.className = "ph-ghost";
  ghost.setAttribute("aria-hidden", "true");
  for (const cell of seen) {
    const copy = cell.cloneNode(true) as HTMLElement;
    copy.tabIndex = -1;
    Object.assign(copy.style, {
      position: "absolute",
      left: `${cell.offsetLeft}px`,
      top: `${cell.offsetTop - page.scrollTop}px`,
      width: `${cell.offsetWidth}px`,
      height: `${cell.offsetHeight}px`,
    });
    ghost.append(copy);
  }

  flushSync(change);
  page.scrollTop = atEnd ? page.scrollHeight : centre(anchor) - before.y;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const after = {
    x: anchor.offsetLeft + anchor.offsetWidth / 2,
    y: centre(anchor) - page.scrollTop,
    size: anchor.offsetWidth,
  };
  const ratio = after.size / before.size;
  const timing = {
    duration: Number.parseFloat(ZOOM.duration),
    easing: ZOOM.easing,
    fill: "both",
  } as const;
  page.after(ghost);
  fastFor(timing.duration);
  ghost.style.transformOrigin = `${before.x}px ${before.y}px`;
  ghost
    .animate(
      [
        { transform: "none", opacity: 1 },
        {
          transform: `translate(${after.x - before.x}px,${after.y - before.y}px) scale(${ratio})`,
          opacity: 0,
        },
      ],
      timing,
    )
    .finished.finally(() => ghost.remove());
  grid.style.transformOrigin = `${after.x - grid.offsetLeft}px ${centre(anchor) - grid.offsetTop}px`;
  const grow = grid.animate(
    [
      {
        transform: `translate(${before.x - after.x}px,${before.y - after.y}px) scale(${1 / ratio})`,
      },
      { transform: "none" },
    ],
    { ...timing, fill: "none" },
  );
  void grow.finished.finally(() => (grid.style.transformOrigin = ""));
}
