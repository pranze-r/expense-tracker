"use client";

import { useLayoutEffect, useRef } from "react";

// ---------------------------------------------------------------------------
// Remember where the last tap landed, so dialogs can grow out of that button.
// A plain module-level listener: it runs before React handles the click, so by
// the time a dialog mounts the position is already known.
// ---------------------------------------------------------------------------
let lastTap: { x: number; y: number; at: number } | null = null;

if (typeof window !== "undefined") {
  window.addEventListener(
    "click",
    (e) => {
      const target = e.target as Element | null;
      const control = target?.closest?.("button, a, [role='button']");
      if (control) {
        // Centre of the button — works for taps and for keyboard "clicks"
        const r = control.getBoundingClientRect();
        lastTap = { x: r.left + r.width / 2, y: r.top + r.height / 2, at: Date.now() };
      } else {
        lastTap = { x: e.clientX, y: e.clientY, at: Date.now() };
      }
    },
    true,
  );
}

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type Props = {
  onClose: () => void;
  labelledBy: string;
  // Classes for the dimmed full-screen layer (padding, vertical offset…)
  overlayClassName?: string;
  // Classes for the card itself (width, max height, scrolling…)
  panelClassName?: string;
  // Set to false to ignore taps on the dimmed area (e.g. while busy)
  dismissOnBackdrop?: boolean;
  children: React.ReactNode;
};

export default function Modal({
  onClose,
  labelledBy,
  overlayClassName = "",
  panelClassName = "",
  dismissOnBackdrop = true,
  children,
}: Props) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // 1) Grow from the tapped button. offset* values ignore transforms, so they
  //    are correct even though the card starts the animation scaled down.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const fresh = lastTap && Date.now() - lastTap.at < 1500;
    const ox = fresh ? lastTap!.x : window.innerWidth / 2;
    const oy = fresh ? lastTap!.y : window.innerHeight / 2;
    panel.style.transformOrigin = `${ox - panel.offsetLeft}px ${oy - panel.offsetTop}px`;
  }, []);

  // 2) Shrink back on the way out. React removes the dialog instantly, so we
  //    leave a non-interactive copy behind that plays the exit animation.
  //    (The copy is only added if the real node was actually removed — in
  //    React's dev Strict Mode the effect cleans up once while still mounted.)
  useLayoutEffect(() => {
    const node = overlayRef.current;
    return () => {
      if (!node || reducedMotion()) return;
      const ghost = node.cloneNode(true) as HTMLElement;
      const parent = node.parentNode ?? document.body;
      queueMicrotask(() => {
        if (node.isConnected) return; // still mounted (Strict Mode), not a real close
        ghost.removeAttribute("id");
        ghost.setAttribute("aria-hidden", "true");
        ghost.setAttribute("inert", "");
        ghost.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
        ghost.classList.remove("modal-backdrop-in");
        ghost.classList.add("modal-ghost");
        (parent.isConnected ? parent : document.body).appendChild(ghost);
        const remove = () => ghost.remove();
        ghost.addEventListener("animationend", (e) => {
          if (e.target === ghost) remove();
        });
        window.setTimeout(remove, 400); // safety net
      });
    };
  }, []);

  return (
    <div
      ref={overlayRef}
      className={`modal-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/40 ${overlayClassName}`}
      onClick={dismissOnBackdrop ? onClose : undefined}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onClick={(e) => e.stopPropagation()}
        className={`modal-panel-in bg-surface border border-line rounded-2xl p-6 shadow-2xl ${panelClassName}`}
      >
        {children}
      </div>
    </div>
  );
}
