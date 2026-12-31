// The box on Today. The assistant only turns words into a request: what to add, what
// to move, or which figures to look up. Dayline does the adding and the looking up,
// so an answer never holds a number the assistant made up, and it never sees a reading.
import { clash, eventTime, readEvents } from "@/lib/calendars";
import type { Weight } from "@/lib/data/body";
import type { Dataset } from "@/lib/data/dataset";
import { workoutTypes, type PlanSession, type WorkoutType } from "@/lib/data/types";
import { addDays, clock, dateRange, daysBetween, isDate, longDate, shortDate } from "@/lib/date";
import type { Db } from "@/lib/db/open";
import { distance, hm, LB, pace, plural, weightUnit, type Units } from "@/lib/format";

export const screenNames = ["today", "check-in", "sleep", "body", "training", "plan", "routes", "trends", "review", "calendar", "sources"] as const;
const metrics = ["sleep", "hrv", "resting_hr", "steps", "readiness", "weight", "run_distance", "run_pace", "ride_distance", "workout_time", "planned"] as const;
type Metric = (typeof metrics)[number];
const sums = ["average", "highest", "lowest", "total", "latest", "count"] as const;
type Sum = (typeof sums)[number];
const AHEAD = 30;
const MOST = 60;

const nullable = (type: string) => ({ type: [type, "null"] });
export const homeSchema = {
  type: "object", additionalProperties: false, required: ["reply", "add", "move", "find", "open"],
  properties: {
    reply: { type: "string", description: "One or two plain sentences, only for what add, move and find cannot do. Otherwise empty." },
    add: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["title", "type", "date", "time", "km", "minutes"],
        properties: { title: { type: "string" }, type: { type: "string", enum: [...workoutTypes, "event"] }, date: { type: "string", description: "YYYY-MM-DD" }, time: { ...nullable("string"), description: "HH:MM, 24 hours" }, km: nullable("number"), minutes: nullable("number") },
      },
    },
    move: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "date", "time"], properties: { id: { type: "integer" }, date: { type: "string" }, time: nullable("string") } } },
    find: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["metric", "calc", "from", "to"], properties: { metric: { type: "string", enum: metrics }, calc: { type: "string", enum: sums }, from: { type: "string" }, to: { type: "string" } } },
    },
    open: { type: ["string", "null"], enum: [...screenNames, null] },
  },
} as const;

export function homeQuestion(plan: PlanSession[], today: string, asked: string) {
  const week = dateRange(today, addDays(today, 13)).map((d) => `${longDate(d).slice(0, 3)} ${d}`).join(", ");
  const text = [
    "A person wrote one line in their health and training calendar. Turn it into what the app should do.",
    "- add: something new for the calendar. Use event for anything that is not training. For something that repeats, add one entry for each date, 8 weeks unless they say otherwise.",
    "- move: an entry from the list below to another day or time. Keep its date when only the time changes.",
    "- find: figures they ask about. The app looks them up and shows them; you do not have them. For a comparison, ask for both spans. For what is planned, use metric planned.",
    "- For find, a night of sleep belongs to the morning it ends. Last week means the last full Monday to Sunday.",
    "- open: the screen that shows more about what they asked, or null.",
    "- reply: leave empty when add, move or find covers it. Never state a figure, and never say that something was added, moved or removed. Removing is done by the person on the Calendar screen: say that, and set open to calendar. The app shows a link; it does not open anything by itself. If they mention pain or illness, tell them to see a doctor. If a date is unclear, ask in reply and add nothing.",
    "- Write titles and reply in their language, in plain words. Titles are short, without the day or time.",
    "",
    `Today: ${longDate(today)}, ${today}. The next two weeks: ${week}.`,
    "On the calendar:",
    ...(plan.length ? plan.map((p) => JSON.stringify({ id: p.id, date: p.date, title: p.title })) : ["nothing"]),
    "",
    "What they wrote:",
    asked,
  ].join("\n");
  return { system: "You read requests for the Dayline app. Answer with JSON only.", text, schema: homeSchema };
}
export const homeSpan = (today: string) => [today, addDays(today, AHEAD)] as const;

/** One line of the answer. `undo` puts it back: removes what was added, or returns what was moved. */
export type Line = { text: string; href?: string };
export type Undo = { added: number[]; moved: { id: number; date: string; time: number | null }[] };
export type HomeAnswer = { lines: Line[]; undo: Undo | null; warn: string[] };

const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null) : []);
const between = (v: unknown, min: number, max: number) => (typeof v === "number" && v >= min && v <= max ? v : null);
const hours = (v: unknown) => {
  const m = typeof v === "string" ? /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(v) : null;
  return m ? Number(m[1]) + Number(m[2]) / 60 : null;
};
const when = (date: string, time: number | null) => `${longDate(date)}${time == null ? "" : ` at ${clock(time)}`}`;

/** Does what the answer asks for, within limits. Null when it makes no sense. */
export function doRequest(db: Db, data: Dataset, weights: Weight[], plan: PlanSession[], units: Units, answer: unknown): HomeAnswer | null {
  if (typeof answer !== "object" || answer === null) return null;
  const a = answer as Record<string, unknown>;
  const { today } = data;
  const lines: Line[] = [];
  const warn = new Set<string>();
  const undo: Undo = { added: [], moved: [] };
  const fits = (date: unknown): date is string => {
    if (!isDate(date)) return false;
    if (date >= today && daysBetween(today, date) <= 730) return true;
    warn.add(`${shortDate(date)} is ${date < today ? "in the past" : "too far ahead"}, so it was not used.`);
    return false;
  };

  // Checked here, not by the assistant, which is never sent these events.
  const note = (s: Parameters<typeof clash>[1], title: string) => {
    const hit = clash(readEvents(db, s.date, s.date), s);
    if (hit && warn.size < 4) warn.add(`${title} on ${shortDate(s.date)}: ${hit.charAt(0).toLowerCase()}${hit.slice(1)}`);
  };

  const adds = list(a.add);
  if (adds.length > MOST) warn.add(`Only the first ${MOST} were added.`);
  db.transaction(() => {
    for (const s of adds.slice(0, MOST)) {
      const title = typeof s.title === "string" ? s.title.trim().slice(0, 60) : "";
      const event = s.type === "event";
      if (!title || !(event || workoutTypes.includes(s.type as WorkoutType)) || !fits(s.date)) continue;
      const time = hours(s.time);
      const km = event ? null : between(s.km, 0.1, 500);
      const minutes = between(s.minutes, 1, 1440);
      const { lastInsertRowid } = db.run("INSERT INTO plan_session (date, time, type, title, distance_m, duration_s, kind) VALUES (?, ?, ?, ?, ?, ?, ?)", s.date, time, event ? "other" : String(s.type), title, km && km * 1000, minutes && Math.round(minutes * 60), event ? "event" : null);
      undo.added.push(Number(lastInsertRowid));
      const size = [km ? `${distance(km * 1000, units)} ${units}` : null, minutes ? hm(minutes) : null].filter(Boolean).join(", ");
      lines.push({ text: `Added ${title}, ${when(s.date, time)}${size ? ` (${size})` : ""}.`, href: `/calendar?day=${s.date}` });
      note({ date: s.date, time, type: event ? "other" : (s.type as WorkoutType), distanceM: km && km * 1000, durationS: minutes && minutes * 60 }, title);
    }
    for (const m of list(a.move).slice(0, MOST)) {
      const old = plan.find((p) => p.id === m.id);
      if (!old || !fits(m.date)) continue;
      if (old.kind === "race") {
        warn.add("Race day stays where it is. You can move it on the Calendar.");
        continue;
      }
      const time = hours(m.time) ?? old.time;
      if (m.date === old.date && time === old.time) continue;
      db.run("UPDATE plan_session SET date = ?, time = ? WHERE id = ?", m.date, time, old.id);
      undo.moved.push({ id: old.id, date: old.date, time: old.time });
      lines.push({ text: `Moved ${old.title} to ${when(m.date, time)}.`, href: `/calendar?day=${m.date}` });
      note({ ...old, date: m.date, time }, old.title);
    }
  });
  // A long series reads better as one line.
  if (undo.added.length > 6) {
    const added = lines.splice(0, undo.added.length);
    lines.unshift({ text: `Added ${undo.added.length} entries. The first: ${added[0]!.text.replace(/^Added /, "")}`, href: added[0]!.href });
  }

  const finds = list(a.find).slice(0, 6);
  for (const f of finds) {
    if (!metrics.includes(f.metric as Metric) || !sums.includes(f.calc as Sum) || !isDate(f.from) || !isDate(f.to)) continue;
    const [from, to] = f.from <= f.to ? [f.from, f.to] : [f.to, f.from];
    lines.push(...look(f.metric as Metric, f.calc as Sum, from, to, data, weights, db, units));
  }

  const did = undo.added.length + undo.moved.length > 0;
  const reply = typeof a.reply === "string" ? a.reply.trim().slice(0, 600) : "";
  // Words from the assistant are shown only when Dayline has nothing of its own to say.
  if (!lines.length && reply) lines.push({ text: reply });
  const screen = screenNames.find((n) => n === a.open);
  if (screen && screen !== "today" && !did && lines.length) lines.push({ text: `Open ${screen[0]!.toUpperCase()}${screen.slice(1)}`, href: `/${screen}` });
  return { lines, undo: did ? undo : null, warn: [...warn] };
}

const names: Record<Exclude<Metric, "planned">, string> = {
  sleep: "sleep", hrv: "HRV", resting_hr: "resting heart rate", steps: "steps", readiness: "readiness", weight: "weight",
  run_distance: "running", run_pace: "running pace", ride_distance: "riding", workout_time: "training time",
};

function look(metric: Metric, calc: Sum, from: string, until: string, data: Dataset, weights: Weight[], db: Db, units: Units): Line[] {
  const { today } = data;
  const span = from === until ? longDate(from) : `${shortDate(from)} to ${shortDate(until)}`;
  if (metric === "planned") {
    const rows = db.all<{ date: string; time: number | null; title: string; distance_m: number | null }>("SELECT date, time, title, distance_m FROM plan_session WHERE date BETWEEN ? AND ? ORDER BY date, time, id LIMIT 12", from, until);
    const own = readEvents(db, from, until).slice(0, 12).map((e) => ({ date: e.date, at: e.start, line: { text: `${longDate(e.date)}, ${eventTime(e).toLowerCase() === "all day" ? "all day" : eventTime(e)}: ${e.title}`, href: `/calendar?day=${e.date}` } }));
    const planned = rows.map((r) => ({ date: r.date, at: r.time, line: { text: `${when(r.date, r.time)}: ${r.title}${r.distance_m ? `, ${distance(r.distance_m, units)} ${units}` : ""}`, href: `/calendar?day=${r.date}` } }));
    const both = [...planned, ...own].sort((x, y) => x.date.localeCompare(y.date) || (x.at ?? -1) - (y.at ?? -1));
    return both.length ? both.map((x) => x.line) : [{ text: `Nothing is planned for ${span}.` }];
  }
  const to = until > today ? today : until;
  const days = from <= to ? dateRange(from < addDays(today, -456) ? addDays(today, -456) : from, to) : [];
  const inDays = <T extends { date: string }>(l: T[]) => l.filter((x) => x.date >= from && x.date <= to);
  const daily = (pick: (d: string) => number | null | undefined) => days.flatMap((date) => { const v = pick(date); return v == null ? [] : [{ date, v }]; });
  const work = (type: WorkoutType | null) => inDays(data.workouts).filter((w) => !type || w.type === type);

  const points: { date: string; v: number }[] =
    metric === "sleep" ? daily((d) => data.days.get(d)?.sleep?.asleep)
    : metric === "hrv" ? daily((d) => data.days.get(d)?.hrv)
    : metric === "resting_hr" ? daily((d) => data.days.get(d)?.restingHr)
    // Today's steps are still counting, so they only count when today is what was asked for.
    : metric === "steps" ? daily((d) => (d === today && from !== today ? null : data.days.get(d)?.steps))
    : metric === "readiness" ? daily((d) => data.derived.get(d)?.readiness)
    : metric === "weight" ? inDays(weights).map((w) => ({ date: w.date, v: w.kg }))
    : metric === "run_distance" || metric === "ride_distance" ? work(metric === "run_distance" ? "run" : "ride").flatMap((w) => (w.distanceM ? [{ date: w.date, v: w.distanceM }] : []))
    : metric === "run_pace" ? work("run").flatMap((w) => (w.distanceM && w.distanceM >= 1000 ? [{ date: w.date, v: w.durationS / w.distanceM }] : []))
    : work(null).map((w) => ({ date: w.date, v: w.durationS / 60 }));
  const name = names[metric];
  if (!points.length) return [{ text: `There are no readings of your ${name} for ${span}.` }];

  const show = (v: number) =>
    metric === "sleep" || metric === "workout_time" ? hm(v)
    : metric === "hrv" ? `${Math.round(v)} ms`
    : metric === "resting_hr" ? `${Math.round(v)} bpm`
    : metric === "steps" ? Math.round(v).toLocaleString("en-US")
    : metric === "readiness" ? `${Math.round(v)} out of 100`
    : metric === "weight" ? `${(units === "mi" ? v * LB : v).toFixed(1)} ${weightUnit(units)}`
    : metric === "run_pace" ? `${pace(1000, v * 1000, units)} per ${units}`
    : `${distance(v, units)} ${units}`;
  const workoutsOnly = metric === "run_distance" || metric === "ride_distance" || metric === "workout_time" || metric === "run_pace";
  const one = metric === "sleep" ? "night" : metric === "run_distance" || metric === "run_pace" ? "run" : metric === "ride_distance" ? "ride" : metric === "workout_time" ? "workout" : metric === "weight" ? "reading" : "day";
  const sum = points.reduce((n, p) => n + p.v, 0);
  const cap = name[0]!.toUpperCase() + name.slice(1);

  if (calc === "count") return [{ text: `${plural(points.length, one)}, ${span}.` }];
  if (calc === "latest") return [{ text: `${cap} on ${shortDate(points.at(-1)!.date)}: ${show(points.at(-1)!.v)}.` }];
  if (calc === "total" && (metric === "steps" || metric === "sleep" || (workoutsOnly && metric !== "run_pace"))) return [{ text: `${cap}, ${span}: ${show(sum)} in total, over ${plural(points.length, one)}.` }];
  if (calc === "highest" || calc === "lowest") {
    const best = points.reduce((b, p) => ((calc === "highest" ? p.v > b.v : p.v < b.v) ? p : b));
    const word = metric === "run_pace" ? (calc === "lowest" ? "Fastest run" : "Slowest run") : one === "run" || one === "ride" || one === "workout" || one === "night" ? `${calc === "highest" ? "Longest" : "Shortest"} ${one}` : `${calc === "highest" ? "Highest" : "Lowest"} ${name}`;
    return [{ text: `${word}, ${span}: ${show(best.v)} on ${shortDate(best.date)}.`, href: workoutsOnly ? `/calendar?day=${best.date}` : undefined }];
  }
  if (points.length === 1) return [{ text: `${cap} on ${longDate(points[0]!.date)}: ${show(points[0]!.v)}.` }];
  // Average pace is all the time over all the distance, not the average of each run.
  const runs = metric === "run_pace" ? work("run").filter((w) => w.distanceM && w.distanceM >= 1000) : [];
  const mean = metric === "run_pace" ? runs.reduce((n, w) => n + w.durationS, 0) / runs.reduce((n, w) => n + w.distanceM!, 0) : sum / points.length;
  return [{ text: `${cap}, ${span}: ${show(mean)} on average, over ${plural(points.length, one)}.` }];
}

/** Puts back what one request did. Only what is still as it was left. */
export function undoRequest(db: Db, undo: Undo) {
  db.transaction(() => {
    for (const id of undo.added) db.run("DELETE FROM plan_session WHERE id = ? AND plan_id IS NULL", id);
    for (const m of undo.moved) if (isDate(m.date)) db.run("UPDATE plan_session SET date = ?, time = ? WHERE id = ?", m.date, m.time, m.id);
  });
}
