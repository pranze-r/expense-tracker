"use client";

// Content that slides open/closed (height + fade) instead of popping in and out.
// Closed content can't be tabbed to or tapped.
export default function Collapsible({
  open,
  children,
  className = "",
}: {
  open: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      aria-hidden={!open}
      ref={(el) => {
        if (!el) return;
        if (open) el.removeAttribute("inert");
        else el.setAttribute("inert", "");
      }}
      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      } ${className}`}
    >
      {/* overflow-clip (not hidden) keeps scroll-linked animations bound to the real scroller;
          the -m-1/p-1 pair leaves room for focus rings */}
      <div className="min-h-0 overflow-clip -m-1 p-1">{children}</div>
    </div>
  );
}
