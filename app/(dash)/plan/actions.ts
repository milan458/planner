"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ask, readAssistant } from "@/lib/assistant/run";
import { isDate, monthDay } from "@/lib/date";
import { ease, makeDraft, numbered, parseAnswers } from "@/lib/plans";
import { planQuestion } from "@/lib/plans/ask";
import { applyChanges } from "@/lib/plans/change";
import { activePlan, draftFromPlan, endPlan, readDraft, useDraft as putOnCalendar, writeDraft } from "@/lib/plans/store";
import { dataset, load } from "@/lib/server";
import type { FormState } from "../calendar/actions";

const refresh = () => revalidatePath("/", "layout");

export async function buildPlan(state: FormState, form: FormData): Promise<FormState> {
  const { db, settings, now } = load();
  const answers = parseAnswers(form, now.date, settings.units);
  if (typeof answers === "string") return { error: answers, saved: state.saved };
  const draft = makeDraft(answers, dataset(), settings);
  if (!draft.sessions.length) return { error: "That leaves no sessions to plan. Add a day.", saved: state.saved };
  writeDraft(db, draft);
  refresh();
  redirect("/plan");
}

export async function acceptPlan(form: FormData) {
  const { db, now } = load();
  const draft = readDraft(db);
  if (draft) putOnCalendar(db, draft, now.date, form.get("replace") === "on");
  refresh();
  redirect("/plan");
}

export async function discardPlan() {
  writeDraft(load().db, null);
  refresh();
}

/** Opens what is left of the plan for changes, made lighter first when asked. */
export async function changePlan(form: FormData) {
  const { db, settings, now } = load();
  const plan = activePlan(db, now.date);
  if (plan) {
    const draft = draftFromPlan(db, plan, now.date, dataset().workouts);
    writeDraft(db, form.get("lighter") === "yes" ? { ...draft, sessions: ease(draft.sessions, now.date, settings.units) } : draft);
  }
  refresh();
}

export async function stopPlan() {
  const { db, now } = load();
  endPlan(db, now.date, dataset().workouts);
  refresh();
}

export async function removeDraftSession(form: FormData) {
  const { db } = load();
  const draft = readDraft(db);
  if (draft) writeDraft(db, { ...draft, before: draft.sessions, talk: null, sessions: numbered(draft.sessions.filter((s) => s.id !== form.get("id"))) });
  refresh();
}

export async function moveDraftSession(state: FormState, form: FormData): Promise<FormState> {
  const { db } = load();
  const draft = readDraft(db);
  const date = form.get("date");
  if (!draft) return state;
  if (!isDate(date) || date < draft.start || date > draft.end) return { error: `Pick a day from ${monthDay(draft.start)} to ${monthDay(draft.end)}.`, saved: state.saved };
  writeDraft(db, { ...draft, before: draft.sessions, talk: null, sessions: numbered(draft.sessions.map((s) => (s.id === form.get("id") ? { ...s, date } : s))) });
  refresh();
  return { error: null, saved: state.saved + 1 };
}

export async function undoDraft() {
  const { db } = load();
  const draft = readDraft(db);
  if (draft?.before) writeDraft(db, { ...draft, sessions: draft.before, before: null, talk: null });
  refresh();
}

/** Sends the draft and the request to the assistant the person connected, and applies what it may change. */
export async function askAssistant(state: FormState, form: FormData): Promise<FormState> {
  const { db, settings, now } = load();
  const stop = (error: string) => ({ error, saved: state.saved });
  const asked = String(form.get("request") ?? "").trim().slice(0, 1000);
  const config = readAssistant();
  const draft = readDraft(db);
  if (!config || !draft) return stop("Connect an assistant on the Sources screen first.");
  if (!asked) return stop("Write what you want to change.");
  const answer = await ask(config, planQuestion(draft, now.date, asked));
  if (!answer.ok) return stop(answer.text);
  if (JSON.stringify(readDraft(db)) !== JSON.stringify(draft)) return stop("The plan changed while the assistant was thinking, so its answer was not used. Ask again.");
  const result = applyChanges(draft, answer.value, settings.units);
  if (!result) return stop("The assistant’s answer did not fit the plan. Try again, or word it differently.");
  writeDraft(db, { ...draft, sessions: result.made ? result.sessions : draft.sessions, before: result.made ? draft.sessions : null, talk: { asked, reply: result.reply || (result.made ? "Done." : "Nothing changed."), refused: result.refused } });
  refresh();
  return { error: null, saved: state.saved + 1 };
}
