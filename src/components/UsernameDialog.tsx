"use client";

import { useEffect, useState } from "react";
import { saveUsername, type Profile } from "@/lib/profile";

// Choose (or change) your username — the name other people see next to the
// entries you add or edit. Your email is never shown.
export default function UsernameDialog({
  initial,
  onClose,
  onSaved,
}: {
  initial: string | null;
  onClose: () => void;
  onSaved: (profile: Profile) => void;
}) {
  const [value, setValue] = useState(initial ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const username = value.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      return setError("Use 3–20 letters, numbers or underscores (no spaces).");
    }
    if (username === initial) return onClose();

    setSaving(true);
    const result = await saveUsername(username);
    setSaving(false);
    if (!result.ok) return setError(result.error);
    onSaved(result.profile);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="username-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-surface border border-line rounded-2xl p-6 shadow-2xl"
      >
        <h2 id="username-title" className="font-display text-2xl text-ink mb-1">
          {initial ? "Change username" : "Choose a username"}
        </h2>
        <p className="text-sm text-muted mb-4">
          This is the name shown next to entries you add or edit in shared books. Your email is never shown.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label htmlFor="username-input" className="text-sm text-muted block mb-1">
              Username
            </label>
            <input
              id="username-input"
              value={value}
              onChange={(e) => setValue(e.target.value.toLowerCase().replace(/\s/g, ""))}
              placeholder="e.g. rahul_k"
              maxLength={20}
              autoFocus
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="w-full border border-line bg-paper rounded-lg px-3 py-2.5 text-base text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-ledger/40 focus:border-ledger"
            />
            <p className="text-xs text-muted mt-1">3–20 characters: letters, numbers, underscore.</p>
          </div>

          {error && (
            <p role="alert" className="text-sm text-rust">
              {error}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 border border-line bg-surface text-ink px-4 py-2.5 rounded-lg text-sm font-medium active:scale-95 transition"
            >
              {initial ? "Cancel" : "Not now"}
            </button>
            <button
              type="submit"
              disabled={saving || !value.trim()}
              className="flex-1 bg-ledger text-paper px-4 py-2.5 rounded-lg text-sm font-medium disabled:opacity-50 active:scale-95 transition"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
