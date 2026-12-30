import "server-only";
import { cache } from "react";
import { loadDataset } from "@/lib/data/dataset";
import { SAMPLE_HOUR, SAMPLE_TODAY } from "@/lib/data/sample";
import { clock, daysBetween, hourOf, shortDate, toLocalIso } from "@/lib/date";
import { currentDb, mode } from "@/lib/db";
import { readSettings } from "@/lib/settings";

/** Everything a screen needs for one request, read once. */
export const load = cache(() => {
  const demo = mode() === "demo";
  const db = currentDb();
  const settings = readSettings(db);
  const iso = toLocalIso(Date.now());
  const now = demo ? { date: SAMPLE_TODAY, hour: SAMPLE_HOUR } : { date: iso.slice(0, 10), hour: hourOf(iso) };
  return { demo, db, settings, now };
});

export const dataset = cache(() => {
  const { db, settings, now } = load();
  return loadDataset(db, settings, now.date);
});

const STALE_HOURS = 36;

export const status = cache((): { text: string; updated: string | null; tone: "plain" | "warn" } => {
  const { demo, db, now } = load();
  const row = db.get<{ success: string | null; newest: string | null }>("SELECT max(last_success) AS success, max(newest_reading) AS newest FROM source");
  const when = (iso: string) => (iso.slice(0, 10) === now.date ? clock(hourOf(iso)) : shortDate(iso.slice(0, 10)));
  const updated = row?.success ? when(row.success) : null;
  if (demo) return { text: "Sample data", updated, tone: "plain" };
  if (!row?.success) return { text: "No data yet", updated, tone: "warn" };
  if (row.newest) {
    const hours = (Date.now() - Date.parse(row.newest)) / 3_600_000;
    if (hours > STALE_HOURS) {
      const days = Math.max(2, daysBetween(row.newest.slice(0, 10), now.date));
      return { text: `Old data: newest reading is ${days} days old`, updated, tone: "warn" };
    }
  }
  return { text: `Updated ${updated}`, updated, tone: "plain" };
});
