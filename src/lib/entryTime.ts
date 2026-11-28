// Time of day for entries. An entry's `date` is a full timestamp; the form
// edits it as a day ("YYYY-MM-DD") plus an optional time ("HH:MM").

const pad = (n: number) => String(n).padStart(2, "0");

// "14:35" in the device's own timezone, for <input type="time">
export function toTimeInput(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Day + time -> the timestamp that gets stored.
//  - time left blank -> the current time of day, on that day
//  - time chosen     -> that time, plus the current seconds, so two entries
//                       given the same minute still stay in the order added
export function dayTimeToIso(day: string, time: string): string {
  const now = new Date();
  const [y, m, d] = (day || "").split("-").map(Number);
  const hasDay = !!y && !!m && !!d;

  let hours = now.getHours();
  let minutes = now.getMinutes();
  if (time) {
    const [hh, mm] = time.split(":").map(Number);
    if (Number.isFinite(hh) && Number.isFinite(mm)) {
      hours = hh;
      minutes = mm;
    }
  }

  const out = new Date(
    hasDay ? y : now.getFullYear(),
    hasDay ? m - 1 : now.getMonth(),
    hasDay ? d : now.getDate(),
    hours,
    minutes,
    now.getSeconds(),
    now.getMilliseconds()
  );
  return isNaN(out.getTime()) ? now.toISOString() : out.toISOString();
}

// Entries given a different day before times existed were pinned to exactly
// 12:00:00.000 — that isn't a real time, so it shouldn't be shown as one.
// (Times chosen now always carry the seconds they were added at, so a real
// 12:00 never looks like this.)
export function isPinnedNoon(iso: string): boolean {
  const d = new Date(iso);
  return d.getHours() === 12 && d.getMinutes() === 0 && d.getSeconds() === 0 && d.getMilliseconds() === 0;
}

// 2:35 pm
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
}
