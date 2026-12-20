export type Theme = "light" | "dark";

// index.html reads the same key before first paint, so the page never flashes the other theme.
const THEME_KEY = "theme";

const root = document.documentElement;
const system = window.matchMedia("(prefers-color-scheme: dark)");
const systemTheme = (): Theme => (system.matches ? "dark" : "light");

/** The theme on screen, from `data-theme` on <html>. */
export function readTheme(): Theme {
  return root.dataset.theme === "dark" ? "dark" : "light";
}

export function subscribeTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** The browser's own chrome takes the page color. */
function tintBrowser() {
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", getComputedStyle(root).getPropertyValue("--paper").trim());
}

// The last theme asked for. The page only turns once the crossfade has captured it, so a
// second press in that gap has to flip this, not what is on screen.
let wanted = readTheme();

function show(theme: Theme) {
  wanted = theme;
  const apply = () => {
    root.dataset.theme = theme;
    tintBrowser();
  };
  // One crossfade of the whole page, so every color turns together.
  if (!document.startViewTransition) return apply();
  // Toggling again mid-fade skips the first fade, which rejects its `ready`.
  document.startViewTransition(apply).ready.catch(() => {});
}

/** Only a choice that differs from the system is kept; otherwise the site follows the system. */
export function toggleTheme() {
  const next: Theme = wanted === "dark" ? "light" : "dark";
  try {
    if (next === systemTheme()) localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, next);
  } catch {
    // storage unavailable
  }
  show(next);
}

export function startTheme() {
  tintBrowser();
  system.addEventListener("change", () => {
    try {
      if (localStorage.getItem(THEME_KEY)) return;
    } catch {
      // storage unavailable
    }
    if (wanted !== systemTheme()) show(systemTheme());
  });
}
