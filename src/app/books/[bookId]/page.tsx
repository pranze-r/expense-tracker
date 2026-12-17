"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { db, type TransactionType } from "@/lib/db";
import {
  addStarterCategories,
  createCategoryLocal,
  createTransactionLocal,
  editTransactionLocal,
  deleteTransactionLocal,
  reorderTransactionsLocal,
  pullBooks,
  pullCategories,
  pullTransactions,
} from "@/lib/sync";
import { fetchProfile, getCachedProfile, personLabel } from "@/lib/profile";
import { compareWithinDay, localDayKey, positionsAfterMove } from "@/lib/entryOrder";
import { dayTimeToIso, formatTime, isPinnedNoon, toTimeInput } from "@/lib/entryTime";
import SortableEntry from "@/components/SortableEntry";
import BookOptionsDialog from "@/components/BookOptionsDialog";
import MembersDialog from "@/components/MembersDialog";
import CategoryPicker from "@/components/CategoryPicker";
import CategoriesDialog from "@/components/CategoriesDialog";
import ExportDialog from "@/components/ExportDialog";
import SegmentedPill from "@/components/SegmentedPill";
import Handoff from "@/components/Handoff";
import Collapsible from "@/components/Collapsible";
import { useCountUp } from "@/lib/useCountUp";
import { EntryListSkeleton } from "@/components/Skeletons";

// 1,23,456.50 — Indian digit grouping, always two decimals
function formatMoney(n: number) {
  return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// <input type="date"> works with local "YYYY-MM-DD" strings
function toDateInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}



// "Today" / "Yesterday" / "Mon, 20 Oct 2026" for a day key like "2026-10-20"
function dayLabel(key: string) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (key === toDateInput(today)) return "Today";
  if (key === toDateInput(yesterday)) return "Yesterday";
  return new Date(`${key}T12:00:00`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// "Today" / "Yesterday" / "20 Oct" — short enough for the add-entry summary line
function shortDay(key: string) {
  if (!key) return "Pick a date";
  const l = dayLabel(key);
  if (l === "Today" || l === "Yesterday") return l;
  return new Date(`${key}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function BookDetailPage() {
  const { bookId } = useParams<{ bookId: string }>();
  const router = useRouter();
  const [showOptions, setShowOptions] = useState(false);
  const closeOptions = useCallback(() => setShowOptions(false), []);
  const [showMembers, setShowMembers] = useState(false);
  const closeMembers = useCallback(() => setShowMembers(false), []);
  const [showExport, setShowExport] = useState(false);
  const closeExport = useCallback(() => setShowExport(false), []);
  const [showCategories, setShowCategories] = useState(false);
  const closeCategories = useCallback(() => setShowCategories(false), []);

  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [type, setType] = useState<TransactionType>("DEBIT");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState(() => toDateInput(new Date()));
  // Optional — left blank, the entry gets the current time
  const [entryTime, setEntryTime] = useState("");
  const [adding, setAdding] = useState(false);
  // The date / time / category part of the add-entry form is tucked away until asked for
  const [showDetails, setShowDetails] = useState(false);

  // Only the entries scroll; the header shrinks a little once they have
  const listRef = useRef<HTMLDivElement>(null);
  const scrollTick = useRef(false);
  const [compact, setCompact] = useState(false);
  const onListScroll = useCallback(() => {
    if (scrollTick.current) return;
    scrollTick.current = true;
    requestAnimationFrame(() => {
      scrollTick.current = false;
      const el = listRef.current;
      if (!el) return;
      const top = el.scrollTop;
      const room = el.scrollHeight - el.clientHeight;
      // Different on/off thresholds, and only when there is plenty to scroll,
      // so shrinking the header can't flip the state back and forth
      setCompact((prev) => (prev ? top > 4 : top > 28 && room > 140));
    });
  }, []);
  // Your own id, to mark your entries "(you)" — read after mount (it lives in
  // this device's storage, which the server render can't see)
  const [myId, setMyId] = useState<string | null>(null);
  useEffect(() => {
    setMyId(getCachedProfile()?.id ?? null);
    // Also refreshes the cached copy, which new entries are stamped from
    fetchProfile().then((p) => {
      if (p && p !== "unauthorized") setMyId(p.id);
    });
  }, []);
  // Day groups the user has folded away (keys like "2026-10-20")
  const [collapsedDays, setCollapsedDays] = useState<Set<string>>(new Set());

  // Drag by the handle only. The small distance stops a tap from starting a drag.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  // A just-dropped entry stays where it was dropped while the saved order
  // catches up, so it doesn't flicker back for a moment
  const [positionOverride, setPositionOverride] = useState<Record<string, number>>({});

  // undefined = still loading, null = this book isn't here (deleted, or no access)
  const book = useLiveQuery(async () => (await db?.books.get(bookId)) ?? null, [bookId]);
  const transactions = useLiveQuery(
    () =>
      db?.transactions
        .where("bookId")
        .equals(bookId)
        .reverse()
        .sortBy("date") ?? [],
    [bookId]
  );
  useEffect(() => {
    setPositionOverride((prev) => (Object.keys(prev).length ? {} : prev));
  }, [transactions]);
  const [initialSyncDone, setInitialSyncDone] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editType, setEditType] = useState<TransactionType>("DEBIT");
  const [editCategoryId, setEditCategoryId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editOriginalDate, setEditOriginalDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editOriginalTime, setEditOriginalTime] = useState("");

  const categories = useLiveQuery(
    async () =>
      ((await db?.categories.where("bookId").equals(bookId).toArray()) ?? []).sort((a, b) =>
        a.name.localeCompare(b.name)
      ),
    [bookId]
  );
  const categoryList = categories ?? [];
  const categoryNames = new Map(categoryList.map((c) => [c.id, c.name]));
  // Viewers can see categories but not create or manage them
  const canEditCategories = book?.myRole !== "VIEWER";
  // Viewers can look at everything but not add or change entries
  const canEditEntries = book?.myRole !== "VIEWER";
  // A selected category may have been removed since it was picked
  const stillExists = (id: string | null) => (id && categoryNames.has(id) ? id : null);

  useEffect(() => {
    // Pull the book itself too, so opening a book directly on a fresh device
    // doesn't briefly look like the book is missing.
    Promise.all([pullBooks(), pullCategories(bookId), pullTransactions(bookId)]).finally(() =>
      setInitialSyncDone(true)
    );
  }, [bookId]);

  async function addTransaction(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseFloat(amount);
    if (isNaN(parsed) || parsed <= 0) return;

    setAdding(true);
    await createTransactionLocal(
      bookId,
      {
        amount: parsed,
        type,
        note: note.trim() || null,
        date: dayTimeToIso(entryDate, entryTime),
        categoryId: stillExists(categoryId),
      },
      // A time you typed places the entry among that day's entries by time;
      // left blank it simply goes to the bottom (the latest)
      { slotByTime: !!entryTime }
    );
    setAmount("");
    setEntryTime(""); // each entry gets its own time
    setNote("");
    setCategoryId(null);
    setAdding(false);
    // `type` and the date stay as chosen — back-filling several entries for
    // the same day (or logging several debits in a row) is common. The time
    // is cleared, since each entry usually has its own.
  }

  function startEditing(t: {
    id: string;
    amount: number;
    note: string | null;
    type: TransactionType;
    categoryId: string | null;
    date: string;
  }) {
    setEditingId(t.id);
    const day = toDateInput(new Date(t.date));
    setEditDate(day);
    setEditOriginalDate(day);
    // Entries pinned to noon before times existed have no real time to show
    const time = isPinnedNoon(t.date) ? "" : toTimeInput(t.date);
    setEditTime(time);
    setEditOriginalTime(time);
    setEditCategoryId(t.categoryId ?? null);
    setEditAmount(String(t.amount));
    setEditNote(t.note ?? "");
    setEditType(t.type === "CREDIT" ? "CREDIT" : "DEBIT");
  }

  async function saveEdit(id: string) {
    const parsed = parseFloat(editAmount);
    if (isNaN(parsed) || parsed <= 0) return;
    await editTransactionLocal(bookId, id, {
      amount: parsed,
      type: editType,
      note: editNote.trim() || null,
      categoryId: stillExists(editCategoryId),
            // Only touch the date/time if one was changed, so otherwise the entry
      // keeps its exact original timestamp
      ...((editDate && editDate !== editOriginalDate) || editTime !== editOriginalTime
        ? { date: dayTimeToIso(editDate || editOriginalDate, editTime) }
        : {}),
    });
    setEditingId(null);
  }

  async function removeTransaction(id: string) {
    setEditingId(null);
    await deleteTransactionLocal(bookId, id);
  }

  // Show the entries already stored on this phone straight away; "Loading…"
  // is only for the first visit, when there's nothing stored yet.
  const loading = transactions === undefined || (transactions.length === 0 && !initialSyncDone);
  const updating = !initialSyncDone && (transactions?.length ?? 0) > 0;

  // Newest day first; within each day, the order the person arranged
  // (top to bottom = the order things happened).
  const list = useMemo(() => {
    const keyed = (transactions ?? []).map((t) => ({
      t: t.id in positionOverride ? { ...t, position: positionOverride[t.id] } : t,
      key: localDayKey(t.date),
    }));
    keyed.sort((a, b) => b.key.localeCompare(a.key) || compareWithinDay(a.t, b.t));
    return keyed.map((k) => k.t);
  }, [transactions, positionOverride]);
  // Entries saved before debit/credit existed have no type — those were
  // all expenses, so anything that isn't an explicit CREDIT counts as out.
  const totalIn = list.filter((t) => t.type === "CREDIT").reduce((sum, t) => sum + t.amount, 0);
  const totalOut = list.filter((t) => t.type !== "CREDIT").reduce((sum, t) => sum + t.amount, 0);
  const balance = totalIn - totalOut;

  // Numbers in the header roll to their new value instead of jumping
  const shownBalance = useCountUp(Math.abs(balance), !loading);
  const shownIn = useCountUp(totalIn, !loading);
  const shownOut = useCountUp(totalOut, !loading);

  // Entries that show up after the list first appeared (added here, or synced
  // from someone else) slide in; the ones already there don't animate.
  const knownIds = useRef<Set<string> | null>(null);
  const isFresh = (id: string) => knownIds.current !== null && !knownIds.current.has(id);
  useEffect(() => {
    if (!loading && transactions) knownIds.current = new Set(transactions.map((t) => t.id));
  });

  // Entries are already sorted (newest day first); bucket them by calendar day.
  const dayGroups: { key: string; items: typeof list; net: number }[] = [];
  for (const t of list) {
    const key = toDateInput(new Date(t.date));
    let group = dayGroups[dayGroups.length - 1];
    if (!group || group.key !== key) {
      group = { key, items: [], net: 0 };
      dayGroups.push(group);
    }
    group.items.push(t);
    group.net += t.type === "CREDIT" ? t.amount : -t.amount;
  }

  async function handleDragEnd(items: typeof list, e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const from = items.findIndex((t) => t.id === active.id);
    const to = items.findIndex((t) => t.id === over.id);
    if (from < 0 || to < 0) return;

    const changes = positionsAfterMove(arrayMove(items, from, to), String(active.id));
    if (Object.keys(changes).length === 0) return;
    setPositionOverride((prev) => ({ ...prev, ...changes }));
    await reorderTransactionsLocal(bookId, changes);
  }

  function toggleDay(key: string) {
    setCollapsedDays((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  if (book === null && initialSyncDone) {
    return (
      <main className="min-h-dvh flex flex-col justify-center px-8 text-center">
        <h1 className="font-display text-2xl text-ink mb-2">This book isn&rsquo;t here anymore</h1>
        <p className="text-sm text-muted mb-6">
          It may have been deleted, or you no longer have access to it.
        </p>
        <Link href="/books" className="text-ledger font-medium">
          Back to my books
        </Link>
      </main>
    );
  }

  return (
    <main className="book-shell h-dvh flex flex-col overflow-hidden">
      <header
        className={`relative z-20 bg-paper px-6 pt-4 pb-3 transition-shadow duration-300 ${
          compact ? "shadow-[0_8px_14px_-10px_rgb(0_0_0/0.35)]" : ""
        }`}
      >
        <div className="flex items-center justify-between mb-3">
          <Link href="/books" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink transition">
            <span className="font-mono">←</span> All books
          </Link>
          <div className="flex items-center gap-2">
            {book && (
              <button
                onClick={() => setShowExport(true)}
                className="h-8 px-3 text-sm text-muted border border-line rounded-md hover:text-ink transition"
              >
                Export
              </button>
            )}
            {book && (
              <button
                onClick={() => setShowMembers(true)}
                className="h-8 px-3 text-sm text-muted border border-line rounded-md hover:text-ink transition"
              >
                Members
              </button>
            )}
            {book?.myRole === "OWNER" && (
              <button
                onClick={() => setShowOptions(true)}
                aria-label="Book options"
                className="w-8 h-8 flex items-center justify-center text-muted border border-line rounded-md hover:text-ink transition"
              >
                ⋯
              </button>
            )}
          </div>
        </div>

        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <Collapsible open={!compact}>
              <p className="font-mono text-xs tracking-[0.2em] uppercase text-muted mb-1">
                {book ? (updating ? "Book · updating…" : "Book") : "Loading…"}
              </p>
            </Collapsible>
            <h1
              className={`font-display text-ink truncate transition-[font-size] duration-300 ${
                compact ? "text-2xl" : "text-3xl"
              }`}
            >
              {book?.name ?? "…"}
            </h1>
          </div>
          <div className="text-right flex-shrink-0">
            <Collapsible open={!compact}>
              <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-muted">Balance</p>
            </Collapsible>
            <p
              className={`font-mono transition-[font-size] duration-300 ${
                compact ? "text-2xl" : "text-3xl"
              } ${balance < 0 ? "text-rust" : "text-ink"}`}
            >
              {balance < 0 ? "−" : ""}₹{formatMoney(shownBalance)}
            </p>
          </div>
        </div>
        <Collapsible open={!compact}>
          <div className="flex gap-6 font-mono text-sm pt-1.5">
            <p className="text-muted">
              In <span className="text-ledger">+₹{formatMoney(shownIn)}</span>
            </p>
            <p className="text-muted">
              Out <span className="text-rust">−₹{formatMoney(shownOut)}</span>
            </p>
          </div>
        </Collapsible>
      </header>

      {canEditEntries ? (
        <form
          onSubmit={addTransaction}
          // If a hidden required field (the date) is empty, open the details so it can be fixed
          onInvalidCapture={() => setShowDetails(true)}
          className="relative z-10 px-6 pb-3 border-b border-line"
        >
          <div className="mb-2">
            <TypeToggle value={type} onChange={setType} />
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount"
              aria-label="Amount"
              className="w-24 shrink-0 border border-line bg-surface rounded-lg px-3 py-2 text-sm text-ink font-mono focus:outline-none focus:ring-2 focus:ring-ledger/40 focus:border-ledger"
            />
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={type === "DEBIT" ? "What was it for?" : "Where did it come from?"}
              aria-label="Note"
              className="min-w-0 flex-1 border border-line bg-surface rounded-lg px-3 py-2 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-ledger/40 focus:border-ledger"
            />
            <button
              type="submit"
              disabled={adding}
              title={type === "DEBIT" ? "Add debit (money out)" : "Add credit (money in)"}
              className={`${
                type === "DEBIT" ? "bg-rust" : "bg-ledger"
              } text-paper w-14 shrink-0 rounded-lg text-sm font-medium disabled:opacity-50 active:scale-95 transition`}
            >
              {adding ? "…" : "Add"}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowDetails((v) => !v)}
            aria-expanded={showDetails}
            className={`mt-2 w-full flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm active:scale-[0.99] transition ${
              showDetails ? "border-ledger/50 bg-ledger-light" : "border-line bg-surface hover:border-ledger/40"
            }`}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
              className="shrink-0 text-muted"
            >
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path d="M3 10h18M8 3v4M16 3v4" />
            </svg>
            <span className="min-w-0 flex-1 truncate text-ink">
              {shortDay(entryDate)} · {entryTime || "now"}
              {stillExists(categoryId) ? ` · ${categoryNames.get(categoryId!)}` : ""}
            </span>
            <span className="shrink-0 flex items-center gap-1 text-xs font-medium text-ledger">
              {showDetails ? "Done" : "Change"}
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
                className={`transition-transform duration-300 ${showDetails ? "rotate-180" : ""}`}
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </span>
          </button>
          <Collapsible open={showDetails}>
            <div className="pt-2 flex flex-col gap-2">
              <div className="flex gap-2">
                <input
                  type="date"
                  required
                  aria-label="Date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="min-w-0 flex-1 border border-line bg-surface rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-ledger/40 focus:border-ledger"
                />
                <input
                  type="time"
                  aria-label="Time (optional — blank uses the current time)"
                  title="Time (optional — blank uses the current time)"
                  value={entryTime}
                  onChange={(e) => setEntryTime(e.target.value)}
                  className="min-w-0 flex-1 border border-line bg-surface rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-ledger/40 focus:border-ledger"
                />
              </div>
              <p className="-mt-1 text-xs text-muted">Time is optional — leave it blank to use the current time.</p>
              <CategoryPicker
                categories={categoryList}
                value={stillExists(categoryId)}
                onChange={setCategoryId}
                onCreate={(name) => createCategoryLocal(bookId, name)}
                onAddStarter={() => addStarterCategories(bookId)}
                canEdit={canEditCategories}
                onManage={() => setShowCategories(true)}
              />
            </div>
          </Collapsible>
        </form>
      ) : (
        <p className="mx-6 mb-3 rounded-lg bg-paper border border-line px-3 py-2.5 text-sm text-muted">
          You have view-only access to this book.
        </p>
      )}

      <div
        ref={listRef}
        onScroll={onListScroll}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 pt-3 pb-10 [scrollbar-width:thin]"
      >
        <Handoff ready={!loading} skeleton={<EntryListSkeleton />}>
        {transactions && (transactions.length === 0 ? (
          <div className="border border-dashed border-line rounded-xl p-8 text-center">
            <p className="text-ink font-medium mb-1">No entries yet</p>
            <p className="text-muted text-sm">Add your first debit or credit above.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {dayGroups.map((g) => {
              const collapsed = collapsedDays.has(g.key);
              return (
                <section key={g.key}>
                  <div className="sticky top-0 z-10 bg-paper pb-2">
                  <button
                    type="button"
                    onClick={() => toggleDay(g.key)}
                    aria-expanded={!collapsed}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-ledger-light border border-line text-left active:scale-[0.99] transition focus:outline-none focus:ring-2 focus:ring-ledger/40"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden
                        className={`text-muted text-xs transition-transform ${collapsed ? "" : "rotate-90"}`}
                      >
                        ▶
                      </span>
                      <span className="font-mono text-sm font-bold tracking-[0.12em] uppercase text-ink">
                        {dayLabel(g.key)}
                      </span>
                      <span className="font-mono text-xs font-bold text-muted">
                        · {g.items.length} {g.items.length === 1 ? "entry" : "entries"}
                      </span>
                    </span>
                    <span
                      className={`font-mono text-sm font-bold whitespace-nowrap ${
                        g.net < 0 ? "text-rust" : "text-ledger"
                      }`}
                    >
                      {g.net < 0 ? "−" : "+"}₹{formatMoney(Math.abs(g.net))}
                    </span>
                  </button>
                  </div>
                  <div
                    aria-hidden={collapsed}
                    ref={(el) => {
                      // Hidden rows must not be tabbable or tappable
                      if (!el) return;
                      if (collapsed) el.setAttribute("inert", "");
                      else el.removeAttribute("inert");
                    }}
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      collapsed ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"
                    }`}
                  >
                  <div className="min-h-0 overflow-clip -mx-1 px-1 -mb-1 pb-1">
                    <DndContext
                      id={`day-${g.key}`}
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      modifiers={[restrictToVerticalAxis, restrictToParentElement]}
                      onDragEnd={(e) => handleDragEnd(g.items, e)}
                    >
                    <SortableContext items={g.items.map((t) => t.id)} strategy={verticalListSortingStrategy}>
                    <ul className="space-y-2">
                      {g.items.map((t) =>
                  editingId === t.id ? (
                    <li key={t.id} className="bg-surface border border-ledger/40 rounded-lg px-3 py-3">
                      <div className="mb-2">
                        <TypeToggle value={editType} onChange={setEditType} compact />
                      </div>
                      <div className="flex gap-2 mb-2">
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          className="w-24 shrink-0 border border-line bg-surface rounded-lg px-2 py-1.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ledger/40 focus:border-ledger"
                        />
                        <input
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          placeholder="Note"
                          className="min-w-0 flex-1 border border-line bg-surface rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ledger/40 focus:border-ledger"
                        />
                      </div>
                      <div className="flex gap-2 mb-2">
                        <input
                          type="date"
                          aria-label="Date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="min-w-0 flex-1 border border-line bg-surface rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ledger/40 focus:border-ledger"
                        />
                        <input
                          type="time"
                          aria-label="Time"
                          value={editTime}
                          onChange={(e) => setEditTime(e.target.value)}
                          className="min-w-0 flex-1 border border-line bg-surface rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ledger/40 focus:border-ledger"
                        />
                      </div>
                      <div className="mb-3">
                        <CategoryPicker
                          compact
                          categories={categoryList}
                          value={stillExists(editCategoryId)}
                          onChange={setEditCategoryId}
                          onCreate={(name) => createCategoryLocal(bookId, name)}
                          onAddStarter={() => addStarterCategories(bookId)}
                          canEdit={canEditCategories}
                          onManage={() => setShowCategories(true)}
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => saveEdit(t.id)}
                          className="bg-ledger text-paper text-xs font-medium px-3 py-1.5 rounded-md active:scale-95 transition"
                        >
                          Save
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          className="text-xs text-muted px-3 py-1.5 rounded-md hover:text-ink transition"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => removeTransaction(t.id)}
                          className="text-xs text-rust px-3 py-1.5 rounded-md ml-auto hover:bg-rust/10 transition"
                        >
                          Delete
                        </button>
                      </div>
                    </li>
                  ) : (
                    <SortableEntry
                      key={t.id}
                      id={t.id}
                      // Only while nothing is being edited, and only if there's something to reorder
                      canDrag={canEditEntries && g.items.length > 1 && editingId === null}
                      onClick={canEditEntries ? () => startEditing(t) : undefined}
                      enter={isFresh(t.id)}
                      className={`bg-surface border border-line rounded-lg px-3 py-3 flex justify-between items-center ${
                        canEditEntries ? "cursor-pointer active:bg-ledger-light/40 transition" : ""
                      }`}
                    >
                      {(handle) => (
                      <>
                      <div className="flex items-center gap-2 min-w-0">
                        {handle}
                        <SyncDot status={t.syncStatus} />
                        <div className="min-w-0">
                          <p className="text-ink text-sm break-words">{t.note || "Untitled"}</p>
                          {(() => {
                            const parts = [
                              isPinnedNoon(t.date) ? null : formatTime(t.date),
                              t.categoryId ? categoryNames.get(t.categoryId) : null,
                            ].filter(Boolean);
                            if (parts.length === 0) return null;
                            return (
                              <p className="font-mono text-xs text-muted mt-0.5">{parts.join(" · ")}</p>
                            );
                          })()}
                          {(() => {
                            const added = personLabel(t.createdById, t.createdByName, myId);
                            const edited = personLabel(t.updatedById, t.updatedByName, myId);
                            if (!added && !edited) return null;
                            return (
                              <p className="font-mono text-[11px] text-muted mt-0.5">
                                {added && <>Added by {added}</>}
                                {added && edited && " · "}
                                {edited && <>Edited by {edited}</>}
                              </p>
                            );
                          })()}
                        </div>
                      </div>
                      <p
                        className={`font-mono text-sm whitespace-nowrap flex-shrink-0 pl-3 ${
                          t.type === "CREDIT" ? "text-ledger" : "text-rust"
                        }`}
                      >
                        {t.type === "CREDIT" ? "+" : "−"}₹{formatMoney(t.amount)}
                      </p>
                      </>
                      )}
                    </SortableEntry>
                  )
                      )}
                    </ul>
                    </SortableContext>
                    </DndContext>
                  </div>
                  </div>
                </section>
              );
            })}
          </div>
        ))}
        </Handoff>
      </div>

      {showMembers && book && (
        <MembersDialog book={book} onClose={closeMembers} onLeft={() => router.push("/books")} />
      )}

      {showExport && book && (
        <ExportDialog
          bookName={book.name}
          transactions={transactions ?? []}
          categoryNames={categoryNames}
          onClose={closeExport}
        />
      )}

      {showCategories && (
        <CategoriesDialog bookId={bookId} categories={categoryList} onClose={closeCategories} />
      )}

      {showOptions && book && (
        <BookOptionsDialog book={book} onClose={closeOptions} onDeleted={() => router.push("/books")} />
      )}
    </main>
  );
}

function TypeToggle({
  value,
  onChange,
  compact = false,
}: {
  value: TransactionType;
  onChange: (v: TransactionType) => void;
  compact?: boolean;
}) {
  // One pill that glides between Debit and Credit, changing colour on the way
  return (
    <SegmentedPill<TransactionType>
      ariaLabel="Entry type"
      value={value}
      onChange={onChange}
      items={[
        { value: "DEBIT", label: "− Debit", hint: compact ? undefined : "money out" },
        { value: "CREDIT", label: "+ Credit", hint: compact ? undefined : "money in" },
      ]}
      pillClass={(v) => (v === "DEBIT" ? "border-rust bg-rust" : "border-ledger bg-ledger")}
      buttonClass={compact ? "px-2 py-1.5 text-xs" : "px-3 py-2.5 text-sm"}
    />
  );
}

function SyncDot({ status }: { status: "synced" | "pending" | "error" }) {
  const color =
    status === "synced" ? "bg-ledger" : status === "pending" ? "bg-amber-500" : "bg-rust";
  const title =
    status === "synced" ? "Synced" : status === "pending" ? "Waiting to sync" : "Sync failed";
  return <span className={`inline-block w-1.5 h-1.5 rounded-full flex-shrink-0 ${color}`} title={title} />;
}
