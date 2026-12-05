import type { Metadata, Viewport } from "next";
import { Fraunces, Inter, IBM_Plex_Mono, Noto_Sans_Devanagari } from "next/font/google";
import SyncProvider from "@/components/SyncProvider";
import ThemeSync from "@/components/ThemeSync";
import { themeInitScript } from "@/lib/theme";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-body",
  weight: ["400", "500", "600"],
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500"],
});

// Used when drawing Marathi/Hindi text into exported PDFs
const notoDeva = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-deva",
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "Expense Tracker",
  description: "Track expenses across multiple shared books, even offline.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Ledger",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#1F6F54",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Sets the theme before the first paint, so there's no flash of the wrong one */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body
        className={`${fraunces.variable} ${inter.variable} ${plexMono.variable} ${notoDeva.variable} font-body bg-backdrop min-h-screen antialiased`}
      >
        <div className="max-w-md mx-auto min-h-screen bg-paper text-ink shadow-sm">
          <ThemeSync />
          <SyncProvider>{children}</SyncProvider>
        </div>
      </body>
    </html>
  );
}