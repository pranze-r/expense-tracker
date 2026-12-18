"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Props = {
  onConfirm: () => void;
  // Text shown at rest / while holding / once it has gone through
  label?: string;
  holdingLabel?: string;
  doneLabel?: string;
  // How long the button has to be held, in milliseconds
  duration?: number;
  disabled?: boolean;
  className?: string;
};

// A button you press and HOLD. A fill sweeps across while you hold; let go
// early and it drains back, hold to the end and onConfirm fires.
// Works with touch, mouse and keyboard (hold Space or Enter).
export default function HoldToConfirmButton({
  onConfirm,
  label = "Hold to delete",
  holdingLabel = "Keep holding…",
  doneLabel = "Deleting…",
  duration = 1300,
  disabled = false,
  className = "",
}: Props) {
  const [holding, setHolding] = useState(false);
  const [done, setDone] = useState(false);
  const timer = useRef<number | null>(null);
  const finished = useRef(false);

  const clear = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  useEffect(() => clear, [clear]);

  const start = useCallback(() => {
    if (disabled || finished.current || timer.current !== null) return;
    setHolding(true);
    navigator.vibrate?.(15);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      finished.current = true;
      setDone(true);
      navigator.vibrate?.([30, 40, 60]);
      onConfirm();
    }, duration);
  }, [disabled, duration, onConfirm]);

  const cancel = useCallback(() => {
    if (finished.current) return;
    clear();
    setHolding(false);
  }, [clear]);

  const filled = holding || done;

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={`${label}. Press and hold for ${(duration / 1000).toFixed(1)} seconds.`}
      onPointerDown={(e) => {
        if (e.button !== 0) return; // left mouse button / touch / pen only
        start();
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()} // long-press must not open the browser menu
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") cancel();
      }}
      onBlur={cancel}
      className={`relative overflow-hidden select-none touch-none [-webkit-touch-callout:none] [-webkit-tap-highlight-color:transparent] rounded-lg border border-rust/50 px-4 py-2.5 text-sm font-medium disabled:opacity-60 transition-transform duration-200 ${
        holding && !done ? "scale-[0.98]" : "scale-100"
      } ${className}`}
    >
      {/* The fill: grows slowly while holding, drains back quickly on release */}
      <span
        aria-hidden
        className="absolute inset-0 origin-left bg-rust"
        style={{
          transform: `scaleX(${filled ? 1 : 0})`,
          transitionProperty: "transform",
          transitionDuration: done ? "0ms" : holding ? `${duration}ms` : "280ms",
          transitionTimingFunction: holding ? "linear" : "cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      />
      {/* The text turns light once the fill has passed under it */}
      <span
        className="relative block transition-colors"
        style={{
          color: filled ? "rgb(var(--c-paper))" : "rgb(var(--c-rust))",
          transitionDuration: "150ms",
          transitionDelay: holding && !done ? `${Math.round(duration * 0.4)}ms` : "0ms",
        }}
      >
        {done ? doneLabel : holding ? holdingLabel : label}
      </span>
    </button>
  );
}