"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  // true once the real content can be shown
  ready: boolean;
  // Placeholder shown while !ready
  skeleton: React.ReactNode;
  // Wait this long before showing the skeleton, so quick loads never flash it
  delay?: number;
  children: React.ReactNode;
};

// Shows a skeleton while loading, then hands off to the real content: the
// skeleton fades out on top while the content fades up underneath.
// If the data is ready fast (the usual case, it's stored on the phone), nothing
// is shown or animated at all.
export default function Handoff({ ready, skeleton, delay = 150, children }: Props) {
  const [skeletonShown, setSkeletonShown] = useState(false); // fade-in has started
  const [leaving, setLeaving] = useState(false); // skeleton fading out
  const [animateContent, setAnimateContent] = useState(false);
  const shownRef = useRef(false);

  useEffect(() => {
    if (!ready) {
      shownRef.current = false;
      setSkeletonShown(false);
      const t = window.setTimeout(() => {
        shownRef.current = true;
        setSkeletonShown(true);
      }, delay);
      return () => window.clearTimeout(t);
    }
    if (shownRef.current) {
      // A skeleton was on screen: hand off
      setAnimateContent(true);
      setLeaving(true);
      const t = window.setTimeout(() => {
        setLeaving(false);
        shownRef.current = false;
        setSkeletonShown(false);
      }, 240);
      return () => window.clearTimeout(t);
    }
  }, [ready, delay]);

  // Content slot first, skeleton second — their positions never change, so
  // React keeps the content mounted through the whole hand-off.
  return (
    <div className="relative">
      {ready && <div className={animateContent ? "handoff-in" : undefined}>{children}</div>}
      {(!ready || leaving) && (
        <div
          aria-hidden={ready}
          className={
            ready
              ? "skeleton-out pointer-events-none absolute inset-x-0 top-0"
              : skeletonShown
                ? "skeleton-in"
                : "opacity-0"
          }
        >
          {skeleton}
        </div>
      )}
    </div>
  );
}
