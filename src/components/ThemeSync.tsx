"use client";

import { useEffect } from "react";
import { applyTheme, readThemePref } from "@/lib/theme";

// Mounted once for the whole app. The page already has the right theme by the
// time it loads (see themeInitScript); this keeps it right afterwards:
// when the phone switches between light and dark (at sunset, say) while the
// choice is "System", and when the choice is changed in another tab.
export default function ThemeSync() {
  useEffect(() => {
    const refresh = () => applyTheme(readThemePref());
    refresh(); // also sets the browser bar color, which the head script can't reach yet

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      media.removeEventListener("change", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  return null;
}
