// Where entries sit within their day.
//
// Each entry has a `position` number. Within one day, entries are shown
// top to bottom by ascending position — the order the expenses happened.
// Positions are only ever compared between entries of the same day.
//
// Moving an entry only needs ONE new number (halfway between its new
// neighbours), so a reorder is a single small update to sync, not a rewrite
// of the whole day.

export const POSITION_STEP = 1000;
// Below this gap two positions are too close to split again — renumber the day
const MIN_GAP = 1e-6;

type Ordered = { id: string; date: string; createdAt: string; position?: number };

const isNum = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

// "2026-10-20" in the device's own timezone — the same day an entry is
// shown under on the book page
export function localDayKey(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Order of two entries on the SAME day. Entries without a position (saved on
// this phone before positions existed, until the next sync fills them in) go
// last, oldest first.
export function compareWithinDay(a: Ordered, b: Ordered): number {
  const pa = isNum(a.position) ? a.position : Infinity;
  const pb = isNum(b.position) ? b.position : Infinity;
  if (pa !== pb) return pa < pb ? -1 : 1;
  return a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}

// Oldest day first, each day in its custom order — how the export lists them
export function compareForLedger(a: Ordered, b: Ordered): number {
  return localDayKey(a.date).localeCompare(localDayKey(b.date)) || compareWithinDay(a, b);
}

// A position that puts a new entry at the bottom of whatever day it lands on
export function bottomPosition(entries: { position?: number }[]): number {
  let max: number | null = null;
  for (const e of entries) {
    if (isNum(e.position) && (max === null || e.position > max)) max = e.position;
  }
  return max === null ? POSITION_STEP : max + POSITION_STEP;
}

// Which slot a timestamp belongs in, among one day's entries in their current
// order: just after the last entry that happened no later. (Entries the person
// arranged by hand aren't necessarily in time order — this still picks a
// sensible, predictable spot.)
export function slotIndexByTime(dayInOrder: { date: string }[], iso: string): number {
  let index = 0;
  dayInOrder.forEach((e, i) => {
    if (e.date <= iso) index = i + 1; // ISO timestamps compare correctly as text
  });
  return index;
}

// Position changes needed to put `entry` into its day by time. `sameDay` is
// every entry already on that day (the entry itself is ignored if it's in
// there). Returns {} when it is the only entry that day.
export function positionsForTimedEntry(
  sameDay: Ordered[],
  entry: { id: string; date: string; createdAt: string }
): Record<string, number> {
  const others = sameDay.filter((e) => e.id !== entry.id).sort(compareWithinDay);
  const at = slotIndexByTime(others, entry.date);
  const ordered: Ordered[] = [
    ...others.slice(0, at),
    { ...entry, position: undefined },
    ...others.slice(at),
  ];
  return positionsAfterMove(ordered, entry.id);
}

// `ordered` is one day's entries in their NEW order, with `movedId` already
// in its new slot. Returns the position changes to save: normally just the
// moved entry; the whole day if there is no room left between its neighbours.
export function positionsAfterMove(ordered: Ordered[], movedId: string): Record<string, number> {
  const i = ordered.findIndex((e) => e.id === movedId);
  if (i < 0 || ordered.length < 2) return {};

  const prev = ordered[i - 1];
  const next = ordered[i + 1];

  // Only the other entries need a usable position (the moved one may be brand new)
  if (ordered.every((e) => e.id === movedId || isNum(e.position))) {
    if (prev && next) {
      const gap = next.position! - prev.position!;
      if (gap > MIN_GAP) return { [movedId]: prev.position! + gap / 2 };
    } else if (prev) {
      return { [movedId]: prev.position! + POSITION_STEP }; // dropped at the bottom
    } else if (next) {
      return { [movedId]: next.position! - POSITION_STEP }; // dropped at the top
    }
  }

  // No usable gap (or some entries have no position yet): renumber the day
  const changes: Record<string, number> = {};
  ordered.forEach((e, idx) => {
    const p = (idx + 1) * POSITION_STEP;
    if (e.position !== p) changes[e.id] = p;
  });
  return changes;
}
