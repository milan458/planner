import { addDays, longDate } from "@/lib/date";
import { kits, goals, type Draft } from "./types";
import { changeSchema, limits } from "./change";

const system = "You adjust training plans for the Dayline app. Answer with JSON only.";

/** Everything an assistant is sent. The Plan screen shows this same text before it goes. */
export function planQuestion(draft: Draft, today: string, request: string) {
  const { answers: a } = draft;
  const limit = limits(draft.sessions);
  const km = (m: number) => Math.round(m / 100) / 10;
  const rows = draft.sessions.map((s) => ({
    id: s.id, date: s.date, day: longDate(s.date).slice(0, 3), type: s.type, title: s.title,
    ...(s.distanceM ? { km: km(s.distanceM) } : {}), ...(s.type !== "run" && s.durationS ? { minutes: Math.round(s.durationS / 60) } : {}),
    ...(s.exercises ? { exercises: s.exercises.map((e) => `${e.name} ${e.sets}x${e.low}-${e.high}`).join("; ") } : {}),
  }));
  const text = [
    "Here is one person's training plan. Change it to fit what they ask for.",
    "Rules:",
    "- Return only the changes that are needed. Leave every other session out of your answer.",
    "- Actions: remove (id), move (id, date), edit (id, and what is new), add (date, type, title, and km or minutes). Set everything else to null.",
    `- Stay between ${draft.start} and ${draft.end}. Never change race day. At most two sessions a day.`,
    `- No run over ${km(limit.runM)} km, and no week over ${km(limit.weekM)} km of running.`,
    "- Keep hard runs and leg days apart, and keep an easier week easier.",
    "- Do not diagnose or treat anything. If they mention pain, illness or a medical condition, make the plan easier and tell them to see a doctor or physiotherapist.",
    "- If they ask for something these rules do not allow, say so in reply. Write reply in their language, in plain words.",
    "",
    `Today: ${today}, a ${longDate(today).split(",")[0]}. The person's week starts on Monday; next Monday is ${addDays(today, 7 - ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7))}.`,
    `Goal: ${a.runs ? goals[a.goal].name + (a.goal === "fitness" ? "" : ` on ${a.raceDate}`) : "strength"}.${a.strength ? ` Equipment: ${kits[a.kit].toLowerCase()}, ${a.minutes} minutes a session.` : ""}`,
    "Plan:",
    ...rows.map((r) => JSON.stringify(r)),
    "",
    "What they ask for:",
    request,
  ].join("\n");
  return { system, text, schema: changeSchema };
}
