// The logged-in user's public profile (id + username), cached on this device
// so entries made offline can still be stamped with your name.

export interface Profile {
  id: string;
  username: string | null;
}

const KEY = "et-profile";

export function getCachedProfile(): Profile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Profile) : null;
  } catch {
    return null;
  }
}

export function setCachedProfile(profile: Profile | null) {
  if (typeof window === "undefined") return;
  try {
    if (profile) localStorage.setItem(KEY, JSON.stringify(profile));
    else localStorage.removeItem(KEY);
  } catch {
    // storage unavailable — the profile just won't be cached
  }
}

// Fetches your profile and refreshes the cache. Offline, falls back to the
// cached copy. "unauthorized" means the login has expired.
export async function fetchProfile(): Promise<Profile | null | "unauthorized"> {
  try {
    const res = await fetch("/api/me");
    if (res.status === 401) return "unauthorized";
    if (!res.ok) return getCachedProfile();
    const profile: Profile = await res.json();
    setCachedProfile(profile);
    return profile;
  } catch {
    return getCachedProfile();
  }
}

export async function saveUsername(
  username: string
): Promise<{ ok: true; profile: Profile } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data?.error ?? "Couldn't save your username." };
    setCachedProfile(data);
    return { ok: true, profile: data };
  } catch {
    return { ok: false, error: "You appear to be offline. Try again when you're connected." };
  }
}

// "priya" / "priya (you)" / "Unnamed member" — never an email address.
// Returns null when we know nothing about who it was (older entries).
export function personLabel(
  id: string | null | undefined,
  name: string | null | undefined,
  myId: string | null
): string | null {
  if (!id && !name) return null;
  const base = name || "Unnamed member";
  return id && id === myId ? `${base} (you)` : base;
}
