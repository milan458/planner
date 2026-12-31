// Changes an assistant asks for. It never writes to a plan itself: each change is
// checked here against the same limits, and one that breaks them is refused.
import { workoutTypes, type WorkoutType } from "@/lib/data/types";
import { addDays, isDate, shortDate, weekday } from "@/lib/date";
import { distance, type Units } from "@/lib/format";
import { numbered } from "./index";
import type { Draft, DraftSession } from "./types";

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const within = (v: unknown, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null);
const monday = (date: string) => addDays(date, -weekday(date));
const running = (list: DraftSession[], week: string) => list.filter((s) => s.type === "run" && s.kind !== "race" && monday(s.date) === week).reduce((sum, s) => sum + (s.distanceM ?? 0), 0);

/** The most a week and a single run may hold: a tenth over the biggest already in the plan. */
export function limits(sessions: DraftSession[]) {
  const runs = sessions.filter((s) => s.type === "run" && s.kind !== "race");
  return {
    weekM: Math.max(10_000, ...[...new Set(runs.map((s) => monday(s.date)))].map((w) => running(sessions, w))) * 1.1,
    runM: Math.max(5_000, ...runs.map((s) => s.distanceM ?? 0)) * 1.1,
  };
}

export const changeSchema = {
  type: "object", additionalProperties: false, required: ["reply", "changes"],
  properties: {
    reply: { type: "string", description: "One to three plain sentences to the person." },
    changes: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["action", "id", "date", "type", "title", "note", "km", "minutes", "exercises"],
        properties: {
          action: { type: "string", enum: ["remove", "move", "edit", "add"] },
          id: { type: ["string", "null"], description: "The session to change. Null for add." },
          date: { type: ["string", "null"], description: "YYYY-MM-DD. For move and add." },
          type: { type: ["string", "null"], description: "run, ride, strength, swim, walk, row, yoga or other. For add." },
          title: { type: ["string", "null"] }, note: { type: ["string", "null"] },
          km: { type: ["number", "null"] }, minutes: { type: ["number", "null"] },
          exercises: {
            type: ["array", "null"],
            items: { type: "object", additionalProperties: false, required: ["name", "sets", "low", "high"], properties: { name: { type: "string" }, sets: { type: "integer" }, low: { type: "integer" }, high: { type: "integer" } } },
          },
        },
      },
    },
  },
} as const;

/** The draft with every allowed change made, and a sentence for each that was not. Null when the answer makes no sense. */
export function applyChanges(draft: Draft, answer: unknown, units: Units): { sessions: DraftSession[]; reply: string; refused: string[]; made: number } | null {
  if (typeof answer !== "object" || answer === null) return null;
  const { reply, changes } = answer as { reply?: unknown; changes?: unknown };
  if (!Array.isArray(changes) || changes.length > 400) return null;
  const limit = limits(draft.sessions);
  const refused = new Set<string>();
  let list = draft.sessions.map((s) => ({ ...s }));
  let made = 0;
  const far = (m: number) => `${distance(m, units, 0)} ${units}`;

  for (const raw of changes as Record<string, unknown>[]) {
    if (typeof raw !== "object" || raw === null) continue;
    const old = list.find((s) => s.id === raw.id);
    const { action } = raw;
    if (action !== "add" && !old) continue;
    if (old?.kind === "race") { refused.add("Race day stays as it is."); continue; }

    let next: DraftSession | null = null;
    if (action === "remove") {
      list = list.filter((s) => s !== old);
      made++;
      continue;
    }
    const km = within(raw.km, 0.5, 100);
    const minutes = within(raw.minutes, 5, 600);
    const exercises = Array.isArray(raw.exercises)
      ? (raw.exercises as Record<string, unknown>[]).slice(0, 10).flatMap((e) => {
          const [name, sets, low, high] = [text(e?.name, 60), within(e?.sets, 1, 6), within(e?.low, 1, 120), within(e?.high, 1, 120)];
          return name && sets && low && high && high >= low ? [{ name, sets: Math.round(sets), low: Math.round(low), high: Math.round(high) }] : [];
        })
      : null;
    if (action === "add") {
      const type = raw.type as WorkoutType;
      if (!isDate(raw.date) || !workoutTypes.includes(type)) continue;
      next = {
        id: `new${made}`, date: raw.date, type, kind: type === "strength" ? "strength" : type === "run" ? "easy" : null, title: text(raw.title, 60) ?? "Session", note: text(raw.note, 300), time: null,
        distanceM: km && km * 1000, durationS: minutes && minutes * 60, targetHr: null, exercises: type === "strength" && exercises?.length ? exercises : null,
      };
    } else if (old && action === "move") {
      if (!isDate(raw.date)) continue;
      next = { ...old, date: raw.date };
    } else if (old && action === "edit") {
      const metres = km ? km * 1000 : old.distanceM;
      const title = text(raw.title, 60) ?? old.title;
      const hard = old.kind === "tempo" || old.kind === "intervals";
      // A hard run under a new name is no longer that run, so its heart rate and steps go too.
      const other = old.type === "run" && title !== old.title && !title.toLowerCase().includes(old.title.toLowerCase().split(" ")[0]!);
      next = {
        ...old, title, note: text(raw.note, 300) ?? (other || (hard && km) ? null : old.note), distanceM: metres,
        ...(other ? { kind: "easy" as const, targetHr: null } : {}),
        durationS: minutes ? minutes * 60 : km && old.distanceM && old.durationS ? Math.round((old.durationS * metres!) / old.distanceM) : old.durationS,
        exercises: old.type === "strength" && exercises?.length ? exercises : old.exercises,
      };
    }
    if (!next) continue;
    if (next.date < draft.start || next.date > draft.end) { refused.add(`${shortDate(next.date)} is outside the plan.`); continue; }
    const others = list.filter((s) => s !== old);
    if (others.filter((s) => s.date === next.date).length >= 2) { refused.add(`${shortDate(next.date)} already has two sessions.`); continue; }
    if (next.type === "run") {
      const grew = (next.distanceM ?? 0) > (old?.distanceM ?? 0);
      if (grew && (next.distanceM ?? 0) > limit.runM) { refused.add(`A run of ${far(next.distanceM!)} is more than this plan allows. The most is ${far(limit.runM)}.`); continue; }
      const week = monday(next.date);
      const total = running([...others, next], week);
      if (total > limit.weekM && total > running(list, week)) { refused.add(`The week of ${shortDate(week)} would come to ${far(total)}. The most is ${far(limit.weekM)}.`); continue; }
    }
    list = [...others, next];
    made++;
  }
  return { sessions: numbered(list), reply: text(reply, 1200) ?? "", refused: [...refused].slice(0, 5), made };
}
