"use server";

import { revalidatePath } from "next/cache";
import { removeWeight, saveHeight, saveWeight } from "@/lib/data/body";
import { load } from "@/lib/server";
import type { FormState } from "../calendar/actions";

export async function logWeight(state: FormState, form: FormData): Promise<FormState> {
  const { db, settings, now } = load();
  const error = saveWeight(db, form, now.date, settings.units);
  if (!error) revalidatePath("/", "layout");
  return { error, saved: state.saved + (error ? 0 : 1) };
}

export async function setHeight(state: FormState, form: FormData): Promise<FormState> {
  const { db, settings } = load();
  const error = saveHeight(db, form, settings.units);
  if (!error) revalidatePath("/", "layout");
  return { error, saved: state.saved + (error ? 0 : 1) };
}

export async function deleteWeight(form: FormData) {
  removeWeight(load().db, String(form.get("date")));
  revalidatePath("/", "layout");
}
