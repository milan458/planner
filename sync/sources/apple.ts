import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { addDays } from "@/lib/date";
import { longestPerDate, minutes, reading, workoutType } from "../convert";
import { AuthError } from "../http";
import { readSecret, writeSecret } from "../secrets";
import type { Batch, DailyIn, RawPoint, Reader, SleepIn } from "../types";

// Reads the daily JSON files the Health Auto Export app leaves in iCloud Drive. No network at all.
type Row = { date?: string; startDate?: string; endDate?: string; qty?: number; Avg?: number; value?: string; source?: string } & Record<string, unknown>;
type Metric = { name: string; units?: string; data?: Row[] };
type Amount = { qty?: number; units?: string } | number | undefined;
type Spot = { latitude: number; longitude: number; altitude?: number; timestamp: string };
type Session = { id?: string; name?: string; start: string; end: string; duration?: number; distance?: Amount; elevationUp?: Amount; avgHeartRate?: Amount; maxHeartRate?: Amount; heartRate?: { avg?: Amount; max?: Amount }; route?: Spot[] };
type File = { data?: { metrics?: Metric[]; workouts?: Session[] } };

const DAY_FILE = /^HealthAutoExport-(\d{4}-\d{2}-\d{2})\.json$/;

/** Where iCloud Drive keeps the app's files. */
export function likelyFolders() {
  const spots =
    process.platform === "win32"
      ? [join(homedir(), "iCloudDrive", "iCloud~com~ifunography~HealthExport"), join(homedir(), "iCloudDrive", "Health Auto Export")]
      : [join(homedir(), "Library/Mobile Documents/iCloud~com~ifunography~HealthExport/Documents")];
  return spots.filter((s) => existsSync(s));
}
export function dayFiles(folder: string): { path: string; date: string; changed: number }[] {
  return readdirSync(folder, { withFileTypes: true, recursive: true }).flatMap((f) => {
    const date = DAY_FILE.exec(f.name)?.[1];
    if (!f.isFile() || !date) return [];
    const path = join(f.parentPath, f.name);
    return [{ path, date, changed: statSync(path).mtimeMs }];
  });
}
export const connectFolder = (id: "apple" | "oura", folder: string) => writeSecret(id, { folder });

/** "2026-12-30 06:53:00 -0500" becomes "2026-12-30T06:53:00-05:00". */
const stamp = (text: string) => text.trim().replace(/^(\S+) (\S+) ([+-]\d\d):?(\d\d)$/, "$1T$2$3:$4");
const at = (text: string) => Date.parse(stamp(text));
const amount = (v: Amount) => reading(typeof v === "object" ? v?.qty : v);
const metres = (v: Amount) => {
  const n = amount(v);
  const unit = typeof v === "object" ? (v?.units ?? "km") : "km";
  return n == null ? null : n * (/^mi/i.test(unit) ? 1609.344 : /^km/i.test(unit) ? 1000 : /^ft/i.test(unit) ? 0.3048 : 1);
};
const average = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

/** Nights, whether the app summed them up or listed every stretch. */
function nightsFrom(rows: Row[]): SleepIn[] {
  const nights: SleepIn[] = [];
  const stretches: { start: number; end: number; row: Row }[] = [];
  for (const r of rows) {
    if (typeof r.sleepStart === "string" && typeof r.sleepEnd === "string") {
      const [deep, rem, light, awake] = [r.deep, r.rem, r.core, r.awake].map((v) => minutes(v, 1 / 60));
      const staged = (deep ?? 0) + (rem ?? 0) + (light ?? 0);
      const total = reading(r.totalSleep) ?? reading(r.asleep);
      if (!total && !staged) continue;
      const end = stamp(r.sleepEnd);
      // All zeros means the band gave no stages, not that there were none.
      nights.push({ date: end.slice(0, 10), start: stamp(r.sleepStart), end, deep: staged ? deep! : null, rem: staged ? rem! : null, light: staged ? light! : null, awake: awake ?? null, asleep: total ? total * 60 : staged });
    } else if (r.startDate && r.endDate && r.value) stretches.push({ start: at(r.startDate), end: at(r.endDate), row: r });
  }
  stretches.sort((a, b) => a.start - b.start);
  let group: typeof stretches = [];
  const close = () => {
    const kinds = { deep: 0, rem: 0, light: 0, awake: 0, plain: 0 };
    let covered = 0;
    for (const s of group) {
      const kind = /deep/i.test(s.row.value!) ? "deep" : /rem/i.test(s.row.value!) ? "rem" : /core|light/i.test(s.row.value!) ? "light" : /awake/i.test(s.row.value!) ? "awake" : /asleep/i.test(s.row.value!) ? "plain" : null;
      if (!kind) continue;
      // Two devices can report the same stretch: count each minute once.
      kinds[kind] += Math.max(0, s.end - Math.max(s.start, covered)) / 60_000;
      covered = Math.max(covered, s.end);
    }
    const staged = kinds.deep + kinds.rem + kinds.light;
    if (staged + kinds.plain > 0) {
      const last = group.reduce((a, b) => (b.end > a.end ? b : a));
      const end = stamp(last.row.endDate!);
      nights.push({ date: end.slice(0, 10), start: stamp(group[0]!.row.startDate!), end, deep: staged ? kinds.deep : null, rem: staged ? kinds.rem : null, light: staged ? kinds.light : null, awake: staged ? kinds.awake : null, asleep: staged + kinds.plain });
    }
    group = [];
  };
  let until = 0;
  for (const s of stretches) {
    if (group.length && s.start - until > 90 * 60_000) close();
    group.push(s);
    until = Math.max(group.length === 1 ? 0 : until, s.end);
  }
  if (group.length) close();
  return longestPerDate(nights);
}

/** The lowest 5-minute average heart rate during sleep. Null unless the readings are close enough together. */
export function overnightLow(night: SleepIn, beats: { t: number; bpm: number }[]) {
  const [from, to] = [Date.parse(night.start), Date.parse(night.end)];
  const buckets = new Map<number, number[]>();
  for (const b of beats) if (b.t >= from && b.t <= to) buckets.set(Math.floor(b.t / 300_000), [...(buckets.get(Math.floor(b.t / 300_000)) ?? []), b.bpm]);
  return buckets.size >= 12 ? Math.min(...[...buckets.values()].map((v) => average(v)!)) : null;
}

export function readFiles(files: File[], who: "apple" | "oura"): Batch {
  const rows = new Map<string, Row[][]>();
  const sessions: Session[] = [];
  for (const f of files) {
    for (const m of f.data?.metrics ?? []) {
      const mine = (m.data ?? []).filter((r) => (who === "oura" ? !r.source || /oura/i.test(r.source) : !r.source || !/^oura$/i.test(r.source)));
      rows.set(m.name, [...(rows.get(m.name) ?? []), mine]);
    }
    sessions.push(...(f.data?.workouts ?? []));
  }
  const all = (name: string) => (rows.get(name) ?? []).flat();
  const nights = nightsFrom(all("sleep_analysis"));

  const daily = new Map<string, DailyIn>();
  const put = (date: string, value: Partial<DailyIn>) => daily.set(date, { ...daily.get(date), ...value, date });
  const byDate = (name: string) => {
    const out = new Map<string, { t: number; v: number }[]>();
    for (const r of all(name)) {
      const v = reading(r.qty ?? r.Avg);
      if (v == null || !r.date) continue;
      out.set(r.date.slice(0, 10), [...(out.get(r.date.slice(0, 10)) ?? []), { t: at(r.date), v }]);
    }
    return out;
  };
  /** The mean during that night's sleep, or of the whole day when nothing falls inside it. */
  const overnight = (name: string, date: string, list: { t: number; v: number }[]) => {
    const night = nights.find((n) => n.date === date);
    const inside = night ? [...byDate(name).values()].flat().filter((r) => r.t >= Date.parse(night.start) && r.t <= Date.parse(night.end)) : [];
    return average((inside.length ? inside : list).map((r) => r.v));
  };

  // A day can be in more than one file. Taking the fullest file, not the sum, avoids counting it twice.
  for (const file of rows.get("step_count") ?? []) {
    const sums = new Map<string, number>();
    for (const r of file) if (r.date && reading(r.qty)) sums.set(r.date.slice(0, 10), (sums.get(r.date.slice(0, 10)) ?? 0) + r.qty!);
    for (const [date, steps] of sums) put(date, { steps: Math.max(Math.round(steps), daily.get(date)?.steps ?? 0) });
  }
  for (const [date, list] of byDate("respiratory_rate")) put(date, { breathing: overnight("respiratory_rate", date, list) });
  for (const [date, list] of byDate("blood_oxygen_saturation")) {
    const v = overnight("blood_oxygen_saturation", date, list)!;
    put(date, { oxygen: v <= 1 ? v * 100 : v });
  }
  if (who === "apple") {
    for (const [date, list] of byDate("heart_rate_variability")) put(date, { hrv: overnight("heart_rate_variability", date, list) });
    for (const [date, list] of byDate("resting_heart_rate")) put(date, { restingHr: list.at(-1)!.v });
  }
  const beats = all("heart_rate").flatMap((r) => (r.date && reading(r.Avg ?? r.qty) ? [{ t: at(r.date), bpm: reading(r.Avg ?? r.qty)! }] : []));
  for (const n of nights) {
    const low = overnightLow(n, beats);
    if (low != null) put(n.date, { overnightLow: low });
  }

  return {
    daily: [...daily.values()],
    sleep: nights,
    workouts: [...new Map(sessions.map((s) => [s.id ?? s.start, s])).entries()].map(([id, s]) => {
      const begin = at(s.start);
      const track = (s.route ?? []).map((p): RawPoint => ({ lat: p.latitude, lon: p.longitude, t: (at(p.timestamp) - begin) / 1000, ele: p.altitude ?? null }));
      return {
        id, start: stamp(s.start), type: workoutType(s.name ?? ""), name: s.name ?? "Workout", durationS: reading(s.duration) ?? (at(s.end) - begin) / 1000,
        distanceM: metres(s.distance), ascentM: metres(s.elevationUp), avgHr: amount(s.avgHeartRate ?? s.heartRate?.avg), maxHr: amount(s.maxHeartRate ?? s.heartRate?.max),
        route: track.length > 1 ? track : false,
      };
    }),
  };
}

export function apple(id: "apple" | "oura"): Reader {
  const folder = readSecret<{ folder: string }>(id)?.folder;
  if (!folder || !existsSync(folder)) throw new AuthError("The Health Auto Export folder is missing from iCloud Drive.");
  return {
    id,
    chunkDays: 31,
    async read(from, to) {
      // A night starts in one day's file and ends in the next. Files changed in the
      // last two days are read whatever their date, because the phone sends them late.
      const recent = Date.now() - 2 * 86_400_000;
      const files = dayFiles(folder).filter((f) => (f.date >= addDays(from, -1) && f.date <= addDays(to, 1)) || (f.changed > recent && f.date < from));
      let broken = 0;
      const parsed = files.sort((a, b) => (a.date < b.date ? -1 : 1)).flatMap((f) => {
        try {
          return [JSON.parse(readFileSync(f.path, "utf8")) as File];
        } catch {
          broken++; // Still being copied by iCloud: the next run gets it.
          return [];
        }
      });
      return { ...readFiles(parsed, id), warning: broken ? `${broken} export ${broken === 1 ? "file is" : "files are"} still arriving from iCloud.` : undefined };
    },
  };
}
