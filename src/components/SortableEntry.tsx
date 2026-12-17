"use client";

import type { ReactNode } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

// One entry card that can be dragged up or down within its day. The drag
// handle is passed to `children`, so the page decides where it sits in the
// card; only the handle starts a drag, so tapping the card still opens the
// editor and scrolling the list still works on a phone.
export default function SortableEntry({
  id,
  canDrag,
  className,
  onClick,
  enter = false,
  children,
}: {
  id: string;
  canDrag: boolean;
  className?: string;
  onClick?: () => void;
  // Slide in (for entries that were just added)
  enter?: boolean;
  children: (handle: ReactNode) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id, disabled: !canDrag });

  const handle = canDrag ? (
    <button
      ref={setActivatorNodeRef}
      type="button"
      aria-label="Drag to reorder"
      {...attributes}
      {...listeners}
      onClick={(e) => e.stopPropagation()}
      className="-ml-1.5 w-7 h-9 shrink-0 flex items-center justify-center rounded-md text-muted/70 hover:text-ink touch-none cursor-grab active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-ledger/40"
    >
      <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden>
        <circle cx="2.5" cy="3" r="1.4" />
        <circle cx="7.5" cy="3" r="1.4" />
        <circle cx="2.5" cy="8" r="1.4" />
        <circle cx="7.5" cy="8" r="1.4" />
        <circle cx="2.5" cy="13" r="1.4" />
        <circle cx="7.5" cy="13" r="1.4" />
      </svg>
    </button>
  ) : null;

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        position: "relative",
        zIndex: isDragging ? 10 : undefined,
      }}
      onClick={onClick}
      className={`${className ?? ""} ${enter ? "entry-in" : "scroll-reveal"} ${isDragging ? "shadow-lg ring-2 ring-ledger/40" : ""}`}
    >
      {children(handle)}
    </li>
  );
}
