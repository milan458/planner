import type { Db } from "@/lib/db/open";
import { addDays, dateRange } from "@/lib/date";
import { clamp } from "@/lib/format";
import type { Checkin, Cup } from "./types";

type Row = { water_ml: number; protein_g: number; supplements: string; cups: string; bedtime: number; wake: number; energy: number | null };

const fromRow = (r: Row): Checkin => ({
  waterMl: r.water_ml, proteinG: r.protein_g, supplements: JSON.parse(r.supplements), cups: JSON.parse(r.cups),
  bedtime: r.bedtime, wake: r.wake, energy: r.energy,
});

export function readCheckin(db: Db, date: string) {
  const row = db.get<Row>("SELECT * FROM checkin WHERE date = ?", date);
  return row ? fromRow(row) : null;
}

/** How far back a day can still be filled in. */
export const CHECKIN_DAYS = 365;

/** The days from `from` to `to`, newest first. Days never logged are null. */
export function readCheckins(db: Db, from: string, to: string) {
  const rows = new Map(db.all<Row & { date: string }>("SELECT * FROM checkin WHERE date BETWEEN ? AND ?", from, to).map((r) => [r.date, fromRow(r)]));
  return dateRange(from, to).reverse().map((date) => ({ date, checkin: rows.get(date) ?? null }));
}
export const canLog = (date: string, today: string) => date <= today && date >= addDays(today, -CHECKIN_DAYS);

/** An empty day. The bedtime and wake time carry over from the last day logged. */
export function newCheckin(db: Db, date: string): Checkin {
  const last = db.get<{ bedtime: number; wake: number }>("SELECT bedtime, wake FROM checkin WHERE date < ? ORDER BY date DESC LIMIT 1", date);
  return { waterMl: 0, proteinG: 0, supplements: [], cups: [], bedtime: last?.bedtime ?? 22.75, wake: last?.wake ?? 6.75, energy: null };
}

/** Accepts only what the screen can produce. Null when it is not a check-in at all. */
export function cleanCheckin(input: unknown): Checkin | null {
  if (typeof input !== "object" || input === null) return null;
  const v = input as Record<string, unknown>;
  const num = (x: unknown, min: number, max: number) => (typeof x === "number" && Number.isFinite(x) ? clamp(x, min, max) : null);
  const waterMl = num(v.waterMl, 0, 10_000);
  const proteinG = num(v.proteinG, 0, 600);
  const bedtime = num(v.bedtime, 0, 23.99);
  const wake = num(v.wake, 0, 23.99);
  if (waterMl == null || proteinG == null || bedtime == null || wake == null) return null;
  if (!Array.isArray(v.supplements) || !Array.isArray(v.cups)) return null;
  const cups = v.cups.slice(0, 12).flatMap((c: unknown): Cup[] => {
    const { t, mg } = (c ?? {}) as Record<string, unknown>;
    const [time, dose] = [num(t, 0, 24), num(mg, 1, 600)];
    return time == null || dose == null ? [] : [{ t: time, mg: Math.round(dose) }];
  });
  const energy = v.energy == null ? null : num(v.energy, 1, 5);
  return {
    waterMl: Math.round(waterMl), proteinG: Math.round(proteinG), supplements: v.supplements.slice(0, 4).map(Boolean), cups,
    bedtime, wake, energy: energy && Math.round(energy),
  };
}

export function saveCheckin(db: Db, date: string, c: Checkin) {
  db.upsert("checkin", ["date"], {
    date, water_ml: c.waterMl, protein_g: c.proteinG, supplements: JSON.stringify(c.supplements), cups: JSON.stringify(c.cups),
    bedtime: c.bedtime, wake: c.wake, energy: c.energy,
  });
}
