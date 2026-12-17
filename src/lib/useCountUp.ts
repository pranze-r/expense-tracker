"use client";

import { useEffect, useRef, useState } from "react";

// Smoothly counts a number up or down to its new value whenever it changes.
// `animate` should be false while data is still loading: the first real value
// is shown straight away instead of counting up from zero.
export function useCountUp(target: number, animate = true, duration = 600) {
  const [value, setValue] = useState(target);
  const shown = useRef(target); // what's on screen right now
  const wasAnimating = useRef(false);

  useEffect(() => {
    const snap = () => {
      shown.current = target;
      setValue(target);
    };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!animate || !wasAnimating.current || reduced) {
      wasAnimating.current = animate;
      snap();
      return;
    }
    const from = shown.current;
    if (from === target) return;

    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3); // ease-out
      const v = t === 1 ? target : from + (target - from) * eased;
      shown.current = v;
      setValue(v);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, animate, duration]);

  return value;
}
