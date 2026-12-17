"use client";

import { useLayoutEffect, useRef, useState } from "react";

type Tab = { key: string; label: string };

type Props = {
  tabs: Tab[];
  activeKey: string;
  onChange: (key: string) => void;
  className?: string;
};

// Text tabs with a single underline that slides (and resizes) to the active tab
export default function UnderlineTabs({ tabs, activeKey, onChange, className = "" }: Props) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [bar, setBar] = useState<{ left: number; width: number } | null>(null);
  const [animate, setAnimate] = useState(false);

  // Measure after every render: labels can change width, e.g. "Settled (3)"
  useLayoutEffect(() => {
    const el = refs.current[activeKey];
    if (!el) return;
    setBar((prev) =>
      prev && prev.left === el.offsetLeft && prev.width === el.offsetWidth
        ? prev
        : { left: el.offsetLeft, width: el.offsetWidth },
    );
  });

  // Turn the transition on only after the first position is in place
  useLayoutEffect(() => {
    if (bar && !animate) {
      const id = requestAnimationFrame(() => setAnimate(true));
      return () => cancelAnimationFrame(id);
    }
  }, [bar, animate]);

  return (
    <div className={`relative flex gap-4 border-b border-line ${className}`}>
      {tabs.map((t) => {
        const active = t.key === activeKey;
        return (
          <button
            key={t.key}
            ref={(el) => {
              refs.current[t.key] = el;
            }}
            type="button"
            onClick={() => onChange(t.key)}
            aria-pressed={active}
            className={`pb-2 text-sm font-medium transition-colors duration-200 ${
              active ? "text-ledger" : "text-muted"
            }`}
          >
            {t.label}
          </button>
        );
      })}
      {bar && (
        <span
          aria-hidden
          className={`pointer-events-none absolute -bottom-px h-0.5 rounded-full bg-ledger ${
            animate ? "transition-[transform,width] duration-300 ease-[cubic-bezier(0.34,1.2,0.5,1)]" : ""
          }`}
          style={{ left: 0, width: bar.width, transform: `translateX(${bar.left}px)` }}
        />
      )}
    </div>
  );
}
