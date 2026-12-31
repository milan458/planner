"use server";

import { revalidatePath } from "next/cache";
import { addSession, addSet, moveSession, removeSession, removeSet } from "@/lib/data/plan";
import { load } from "@/lib/server";

export type FormState = { error: string | null; saved: number };

export async function saveSession(state: FormState, form: FormData): Promise<FormState> {
  const { db, settings } = load();
  const error = addSession(db, form, settings.units);
  if (!error) revalidatePath("/", "layout");
  return { error, saved: state.saved + (error ? 0 : 1) };
}

export async function saveSet(state: FormState, form: FormData): Promise<FormState> {
  const { db, settings } = load();
  const error = addSet(db, form, settings.units);
  if (!error) revalidatePath("/", "layout");
  return { error, saved: state.saved + (error ? 0 : 1) };
}

export async function deleteSession(form: FormData) {
  removeSession(load().db, Number(form.get("id")));
  revalidatePath("/", "layout");
}

export async function deleteSet(form: FormData) {
  removeSet(load().db, Number(form.get("id")));
  revalidatePath("/", "layout");
}

export async function saveMove(state: FormState, form: FormData): Promise<FormState> {
  const error = moveSession(load().db, Number(form.get("id")), form.get("date"));
  if (!error) revalidatePath("/", "layout");
  return { error, saved: state.saved + (error ? 0 : 1) };
}
