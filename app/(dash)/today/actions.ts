"use server";

import { revalidatePath } from "next/cache";
import { doRequest, homeQuestion, homeSpan, undoRequest, type HomeAnswer, type Undo } from "@/lib/assistant/home";
import { ask, readAssistant } from "@/lib/assistant/run";
import { readWeights } from "@/lib/data/body";
import { readPlan } from "@/lib/data/plan";
import { addDays } from "@/lib/date";
import { dataset, load } from "@/lib/server";

export type AskState = { asked: string; error: string | null; answer: HomeAnswer | null; count: number };

export async function askHome(state: AskState, form: FormData): Promise<AskState> {
  const count = state.count + 1;
  const undo = form.get("undo");
  if (typeof undo === "string") {
    const u = JSON.parse(undo) as Undo;
    undoRequest(load().db, { added: u.added.map(Number), moved: u.moved.map((m) => ({ id: Number(m.id), date: String(m.date), time: m.time == null ? null : Number(m.time) })) });
    revalidatePath("/", "layout");
    return { asked: state.asked, error: null, answer: { lines: [{ text: "Undone." }], undo: null, warn: [] }, count };
  }
  const { db, settings, now } = load();
  const asked = String(form.get("request") ?? "").trim().slice(0, 500);
  const stop = (error: string) => ({ asked, error, answer: null, count });
  const config = readAssistant();
  if (!config) return stop("Connect an assistant on the Sources screen first.");
  if (!asked) return stop("Write something first.");
  const data = dataset();
  const [from, to] = homeSpan(now.date);
  const plan = readPlan(db, from, to, data.workouts).filter((p) => !p.workoutId);
  const r = await ask(config, homeQuestion(plan, now.date, asked));
  if (!r.ok) return stop(r.text);
  const answer = doRequest(db, data, readWeights(db, addDays(now.date, -456), now.date), plan, settings.units, r.value);
  if (!answer || (!answer.lines.length && !answer.warn.length)) return stop("That was not clear enough to act on. Try naming a day, or what you want to know.");
  if (answer.undo) revalidatePath("/", "layout");
  return { asked, error: null, answer, count };
}
