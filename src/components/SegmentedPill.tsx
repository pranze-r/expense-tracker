"use client";

import { useLayoutEffect, useRef, useState } from "react";

type Item<T extends string> = {
  value: T;
  label: React.ReactNode;
  // Small second line under the label (optional)
  hint?: string;
};

type Props<T extends string> = {
  items: Item<T>[];
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
  // Classes for the sliding pill, per option — lets the pill change colour as
  // it glides (e.g. rust for Debit, green for Credit).
  pillClass: (v: T) => string;
  // Padding / text size of each button
  buttonClass?: string;
  // Text colour of the buttons that are not selected
  inactiveTextClass?: string;
  className?: string;
};

const GAP = "0.5rem"; // keep in sync with `gap-2`

// A row of buttons with ONE highlighted pill that glides to whichever button
// is tapped, instead of each button changing colour on its own.
export default function SegmentedPill<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  pillClass,
  buttonClass = "px-3 py-2.5 text-sm",
  inactiveTextClass = "text-muted",
  className = "",
}: Props<T>) {
  const index = Math.max(
    0,
    items.findIndex((i) => i.value === value),
  );
  const n = items.length;

  // Don't animate the very first paint (the pill would slide in from the left)
  const [ready, setReady] = useState(false);
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      setReady(true);
    }
  }, []);

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`relative isolate grid gap-2 ${className}`}
      style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
    >
      {/* The gliding pill */}
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-y-0 left-0 z-10 rounded-lg border-2 ${
          ready ? "pill-glide" : ""
        } ${pillClass(value)}`}
        style={{
          width: `calc((100% - ${GAP} * ${n - 1}) / ${n})`,
          transform: `translateX(calc(${index} * (100% + ${GAP})))`,
        }}
      />
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(item.value)}
            className={`relative min-w-0 rounded-lg border-2 border-line bg-surface text-center font-medium transition-colors duration-200 ${buttonClass} ${
              active ? "text-paper" : inactiveTextClass
            }`}
          >
            {/* Labels sit above the pill (z-20) so they stay readable */}
            <span className="relative z-20 block whitespace-nowrap">{item.label}</span>
            {item.hint && (
              <span className="relative z-20 block whitespace-nowrap text-xs font-normal">
                {item.hint}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
