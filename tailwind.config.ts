import type { Config } from "tailwindcss";

// Colors are CSS variables (see globals.css) so the whole app can switch
// between the light and dark theme. The `<alpha-value>` part keeps
// opacity classes like `bg-ledger/10` or `ring-ledger/40` working.
const color = (name: string) => `rgb(var(--c-${name}) / <alpha-value>)`;

const config: Config = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  // The theme is chosen by <html data-theme="dark"> (set in lib/theme.ts)
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        paper: color("paper"),       // page background
        surface: color("surface"),   // cards, inputs, dialogs
        backdrop: color("backdrop"), // behind the phone-width column on wide screens
        ink: color("ink"),           // main text
        ledger: {
          DEFAULT: color("ledger"),
          dark: color("ledger-dark"),
          light: color("ledger-light"),
        },
        rust: color("rust"),
        line: color("line"),
        muted: color("muted"),
      },
      fontFamily: {
        display: ["var(--font-display)", "serif"],
        body: ["var(--font-body)", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
