import { addDays, daysBetween, toLocalIso } from "@/lib/date";
import type { Db } from "@/lib/db/open";
import { buildRoute } from "@/lib/route";
import { sources, type SourceId } from "@/lib/sources";
import { AuthError, LaterError } from "./http";
import { apple } from "./sources/apple";
import { coros } from "./sources/coros";
import { garmin } from "./sources/garmin";
import { whoop } from "./sources/whoop";
import type { Batch, Reader } from "./types";

const FIRST_LOAD_DAYS = 365;
const LATE_DAYS = 7;
const ROUTE_TRIES = 5;
/** Raised when more kinds of route can be read, so that skipped ones are asked for once more. */
const ROUTE_RULES = 2;

export type SourceRow = { id: SourceId; state: string; connected_at: string; last_success: string | null; newest_reading: string | null; key_expiry: string | null; message: string | null; retry_after: string | null; progress: string | null };
/** `through`: loaded up to this day. `until`: the first load has worked back to this day, on its way to `target`. */
export type Progress = { through?: string; until?: string; target: string; routeDay?: string; routesUsed?: number; tries?: Record<string, number>; routeRules?: number };

export const readerFor = (id: SourceId): Reader => ({ whoop, garmin, coros, apple: () => apple("apple"), oura: () => apple("oura") })[id]();

const nowIso = () => toLocalIso(Date.now());
const counts = (db: Db, id: SourceId) =>
  db.get<{ days: number; nights: number; workouts: number; points: number }>(
    `SELECT (SELECT count(*) FROM daily WHERE source = ?1) AS days, (SELECT count(*) FROM sleep WHERE source = ?1) AS nights,
      (SELECT count(*) FROM workout WHERE source = ?1) AS workouts, (SELECT count(*) FROM route_point WHERE workout_id LIKE ?1 || ':%') AS points`, id,
  )!;

/** Stores what a brand sent. Known values are corrected, and a missing one never erases what is there. */
function store(db: Db, id: SourceId, batch: Batch) {
  for (const d of batch.daily) {
    const row = { date: d.date, source: id, hrv: d.hrv ?? null, resting_hr: d.restingHr ?? null, overnight_low: d.overnightLow ?? null, breathing: d.breathing ?? null, oxygen: d.oxygen ?? null, steps: d.steps == null ? null : Math.round(d.steps) };
    if (Object.values(row).slice(2).some((v) => v != null)) db.upsert("daily", ["date", "source"], row, { keep: true });
  }
  for (const s of batch.sleep) db.upsert("sleep", ["date", "source"], { ...s, source: id }, { keep: true });
  for (const w of batch.workouts) {
    const key = `${id}:${w.id}`;
    const points = Array.isArray(w.route) ? buildRoute(w.route) : [];
    const before = db.get<{ route_state: string }>("SELECT route_state FROM workout WHERE id = ?", key)?.route_state;
    const state = points.length > 1 ? "done" : (before ?? (w.route === true ? "wanted" : "none"));
    db.upsert("workout", ["id"], {
      id: key, source: id, date: w.start.slice(0, 10), start: w.start, type: w.type, name: w.name, duration_s: w.durationS,
      distance_m: w.distanceM, ascent_m: w.ascentM, avg_hr: w.avgHr, max_hr: w.maxHr, route_state: state,
    }, { keep: true });
    if (points.length > 1) putRoute(db, key, points);
  }
}

function putRoute(db: Db, key: string, points: ReturnType<typeof buildRoute>) {
  db.run("DELETE FROM route_point WHERE workout_id = ?", key);
  points.forEach((p, seq) => db.run("INSERT INTO route_point (workout_id, seq, lat, lon, t, ele, pace) VALUES (?, ?, ?, ?, ?, ?, ?)", key, seq, p.lat, p.lon, p.t, p.ele, p.pace));
}

function newestReading(db: Db, id: SourceId) {
  const night = db.get<{ v: string | null }>("SELECT max(end) AS v FROM sleep WHERE source = ?", id)?.v;
  const session = db.get<{ start: string; duration_s: number }>("SELECT start, duration_s FROM workout WHERE source = ? ORDER BY start DESC LIMIT 1", id);
  const day = db.get<{ v: string | null }>("SELECT max(date) AS v FROM daily WHERE source = ?", id)?.v;
  const all = [night, session && toLocalIso(Date.parse(session.start) + session.duration_s * 1000), day && toLocalIso(new Date(`${day}T00:00:00`).getTime())].filter((v): v is string => Boolean(v));
  return all.sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;
}

export type Outcome = { ok: boolean; line: string };

export async function syncSource(db: Db, id: SourceId, { force = false, say = (_: string) => {} } = {}): Promise<Outcome> {
  const { name } = sources[id];
  const row = db.get<SourceRow>("SELECT * FROM source WHERE id = ?", id)!;
  if (!force && row.retry_after && Date.parse(row.retry_after) > Date.now()) return { ok: true, line: `${name}: waiting until ${row.retry_after.slice(11, 16)}, as they asked.` };
  if (row.state === "reconnect" && !force) return { ok: false, line: `${name}: needs reconnecting. ${sources[id].fix}` };

  const before = counts(db, id);
  const today = nowIso().slice(0, 10);
  const progress: Progress = row.progress ? (JSON.parse(row.progress) as Progress) : { target: addDays(today, -FIRST_LOAD_DAYS) };
  const warnings = new Set<string>();
  const set = (values: Partial<SourceRow>) => {
    const keys = Object.keys(values);
    db.run(`UPDATE source SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`, ...(Object.values(values) as string[]), id);
  };
  /** The data and the note of how far we got are saved together, so stopping here loses and repeats nothing. */
  const commit = (batch: Batch) => {
    if (batch.warning) warnings.add(batch.warning);
    db.transaction(() => {
      store(db, id, batch);
      set({ progress: JSON.stringify(progress) });
    });
  };

  let routesNow = 0;
  /** Newest first and slowly, because brands limit file downloads. One bad file never holds up the rest. */
  async function routes(reader: Reader) {
    if (!reader.route) return;
    if (progress.routeDay !== today) Object.assign(progress, { routeDay: today, routesUsed: 0 });
    const tries = (progress.tries ??= {});
    const waiting = db.all<{ id: string }>("SELECT id FROM workout WHERE source = ? AND route_state = 'wanted' ORDER BY start DESC", id).sort((a, b) => (tries[a.id] ?? 0) - (tries[b.id] ?? 0));
    let failedInARow = 0;
    for (const w of waiting) {
      if (routesNow >= reader.route.perRun || (progress.routesUsed ?? 0) >= reader.route.perDay || failedInARow === 5) break;
      routesNow++;
      progress.routesUsed = (progress.routesUsed ?? 0) + 1;
      let state = "wanted";
      let points: ReturnType<typeof buildRoute> = [];
      try {
        points = buildRoute(await reader.route.read(w.id.slice(id.length + 1)));
        state = points.length > 1 ? "done" : "none";
        delete tries[w.id];
        failedInARow = 0;
      } catch (e) {
        if (e instanceof AuthError || (e instanceof LaterError && e.retryAt)) throw e;
        failedInARow++;
        tries[w.id] = (tries[w.id] ?? 0) + 1;
        if (tries[w.id]! >= ROUTE_TRIES) {
          state = "unread";
          delete tries[w.id];
        }
        warnings.add(`Some routes could not be loaded: ${e instanceof Error ? e.message.replace(/\.$/, "") : "unknown reason"}.`);
      }
      db.transaction(() => {
        if (points.length > 1) putRoute(db, w.id, points);
        db.run("UPDATE workout SET route_state = ? WHERE id = ?", state, w.id);
        set({ progress: JSON.stringify(progress) });
      });
      if (routesNow % 5 === 0) say(`${name}: ${routesNow} route files read`);
    }
  }

  try {
    const reader = readerFor(id);
    if (reader.route && progress.routeRules !== ROUTE_RULES) {
      askAgain(db, id);
      progress.routeRules = ROUTE_RULES;
    }
    // 1. New days, and the last week again: devices upload late and scores get corrected.
    let from = addDays(progress.through && progress.through < today ? progress.through : today, -LATE_DAYS);
    const first = from;
    while (from <= today) {
      const last = addDays(from, reader.chunkDays - 1);
      const to = last < today ? last : today;
      const batch = await reader.read(from, to);
      progress.through = to;
      commit(batch);
      from = addDays(to, 1);
    }
    progress.until ??= first;
    set({ last_success: nowIso(), newest_reading: newestReading(db, id), state: "connected", message: null, retry_after: null, progress: JSON.stringify(progress) });

    // The newest routes come before the long first load, so there is something to see.
    await routes(reader);

    // 2. The first load, working backwards a page at a time.
    while (progress.until > progress.target) {
      const start = addDays(progress.until, -reader.chunkDays);
      const begin = start > progress.target ? start : progress.target;
      const batch = await reader.read(begin, addDays(progress.until, -1));
      progress.until = begin;
      commit(batch);
      say(`${name}: ${daysBetween(begin, today)} of ${daysBetween(progress.target, today)} days`);
    }

    // 3. Whatever room is left goes to older routes.
    await routes(reader);
    set({ message: [...warnings].join(" ") || null, last_success: nowIso() });
    const after = counts(db, id);
    const change = (k: keyof typeof after, label: string) => `${after[k]} ${label}${after[k] === before[k] ? "" : ` (${after[k] > before[k] ? "+" : ""}${after[k] - before[k]})`}`;
    return { ok: true, line: `${name}: ${change("days", "days")}, ${change("nights", "nights")}, ${change("workouts", "workouts")}, ${change("points", "route points")}.${warnings.size ? ` ${[...warnings].join(" ")}` : ""}` };
  } catch (error) {
    // Whatever was already stored stays. Only the note about what went wrong is written.
    const text = error instanceof Error ? error.message : "Something went wrong.";
    if (error instanceof AuthError) {
      set({ state: "reconnect", message: text });
      return { ok: false, line: `${name}: ${text} ${sources[id].fix}` };
    }
    const retryAt = error instanceof LaterError ? error.retryAt : null;
    set({ message: `${text} Your data is kept, and Dayline will try again.`, retry_after: retryAt ? toLocalIso(retryAt) : null });
    return { ok: false, line: `${name}: ${text} Nothing was lost. The next run will catch up.` };
  }
}

/** Puts skipped workouts that covered a distance back in line for their route. */
export const askAgain = (db: Db, id: SourceId) =>
  db.run("UPDATE workout SET route_state = 'wanted' WHERE source = ? AND route_state IN ('none', 'unread') AND distance_m > 0", id);

/** Called after a sign-in or key has been accepted. */
export function markConnected(db: Db, id: SourceId, keyExpiry: string | null = null) {
  db.run(
    `INSERT INTO source (id, state, connected_at, key_expiry) VALUES (?, 'connected', ?, ?)
     ON CONFLICT (id) DO UPDATE SET state = 'connected', message = NULL, retry_after = NULL, key_expiry = excluded.key_expiry`,
    id, nowIso(), keyExpiry,
  );
}
