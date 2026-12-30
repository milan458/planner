import type { WorkoutType } from "@/lib/data/types";
import { toLocalIso } from "@/lib/date";

/** A real reading, or null. Brands send 0 for "not measured", which must never be shown as zero. */
export const reading = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
};
/** Minutes of a sleep stage, where 0 is a real answer. */
export const minutes = (v: unknown, unit: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v / unit : null);

/** "-05:00", "-0500" or "Z" in minutes. */
export function offsetMinutes(text: string) {
  const m = /([+-])(\d\d):?(\d\d)$/.exec(text.trim());
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}
export const atOffset = (iso: string, offset: string) => toLocalIso(Date.parse(iso), offsetMinutes(offset));

const kinds: [RegExp, WorkoutType][] = [
  [/strength|weight|lifting|functional|crossfit|hiit|gym/i, "strength"],
  [/row/i, "row"],
  [/run|treadmill/i, "run"],
  [/cycl|bik|ride|spin/i, "ride"],
  [/swim|pool/i, "swim"],
  [/walk|hik/i, "walk"],
  [/yoga|pilates|stretch|flexib/i, "yoga"],
];
export const workoutType = (name: string): WorkoutType => kinds.find(([re]) => re.test(name))?.[1] ?? "other";

/** "trail_running" becomes "Trail running". */
export function tidyName(text: string) {
  const s = text.replace(/[_-]+/g, " ").trim();
  return s ? s[0]!.toUpperCase() + s.slice(1) : "Workout";
}

/** One night per date: the longest sleep wins, and naps lose. */
export function longestPerDate<T extends { date: string; start: string; end: string }>(rows: T[]): T[] {
  const best = new Map<string, T>();
  const length = (r: T) => Date.parse(r.end) - Date.parse(r.start);
  for (const r of rows) if (!best.has(r.date) || length(r) > length(best.get(r.date)!)) best.set(r.date, r);
  return [...best.values()];
}
