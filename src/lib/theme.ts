// Light / dark theme. The choice is "system" (follow the phone or computer),
// "light" or "dark", and is remembered on this device only.
//
// The theme itself is just <html data-theme="light|dark">; the colors for each
// live in globals.css.

export type ThemePref = "system" | "light" | "dark";
export type Theme = "light" | "dark";

export const THEME_KEY = "theme";

// Browser bar / status bar color for each theme
const BAR_COLOR: Record<Theme, string> = { light: "#1F6F54", dark: "#111512" };

export function readThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system"; // storage blocked — follow the system
  }
}

function systemTheme(): Theme {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function resolveTheme(pref: ThemePref): Theme {
  return pref === "system" ? systemTheme() : pref;
}

// Puts a theme on the page right now
export function applyTheme(pref: ThemePref) {
  const theme = resolveTheme(pref);
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR_COLOR[theme]);
}

// Saves the person's choice and applies it
export function setThemePref(pref: ThemePref) {
  try {
    // "system" is the default, so it's stored as nothing at all
    if (pref === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, pref);
  } catch {
    // not saved, but it still applies for this visit
  }
  applyTheme(pref);
  window.dispatchEvent(new Event("themechange"));
}

// Runs in <head> before the page is painted, so a dark-theme user never sees a
// flash of the light theme while the app loads. Same rules as above, kept tiny.
export const themeInitScript = `(function(){try{var p=localStorage.getItem(${JSON.stringify(THEME_KEY)});var d=p==="dark"||(p!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}})();`;
