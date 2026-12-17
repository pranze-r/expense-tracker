"use client";

import { useEffect, useState } from "react";
import { readThemePref, setThemePref, type ThemePref } from "@/lib/theme";

const ORDER: ThemePref[] = ["system", "light", "dark"];
const LABEL: Record<ThemePref, string> = { system: "System", light: "Light", dark: "Dark" };

const ICON: Record<ThemePref, React.ReactNode> = {
  // computer screen
  system: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  // sun
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  // moon
  dark: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
};

// One small button that steps through System -> Light -> Dark
export default function ThemeToggle({ className = "" }: { className?: string }) {
  // Unknown until we're in the browser (storage isn't available on the server)
  const [pref, setPref] = useState<ThemePref | null>(null);

  useEffect(() => {
    const read = () => setPref(readThemePref());
    read();
    window.addEventListener("themechange", read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener("themechange", read);
      window.removeEventListener("storage", read);
    };
  }, []);

  if (pref === null) return <span className={`inline-block w-5 h-5 ${className}`} aria-hidden />;

  const next = ORDER[(ORDER.indexOf(pref) + 1) % ORDER.length];

  return (
    <button
      type="button"
      onClick={() => setThemePref(next)}
      title={`Theme: ${LABEL[pref]} — tap for ${LABEL[next]}`}
      aria-label={`Theme: ${LABEL[pref]}. Switch to ${LABEL[next]}`}
      className={`inline-flex items-center justify-center w-5 h-5 text-muted hover:text-ink transition ${className}`}
    >
      <svg
        key={pref}
        className="icon-pop"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {ICON[pref]}
      </svg>
    </button>
  );
}
