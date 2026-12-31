"use server";

import { spawn } from "node:child_process";
import { join } from "node:path";
import { revalidatePath } from "next/cache";
import { assistants, isAssistant } from "@/lib/assistant";
import { connectAssistant as tryAssistant, readAssistant, saveAssistant } from "@/lib/assistant/run";
import { removeCalendar } from "@/sync/calendars";
import { realDb } from "@/lib/db";
import { load } from "@/lib/server";
import { parseSettings, writeSettings } from "@/lib/settings";
import { isSource, sources } from "@/lib/sources";
import { writeSecret } from "@/sync/secrets";

export type Result = { ok: boolean; text: string } | null;

/** Runs the same command a terminal would. Keys never pass through the browser or this page. */
function command(args: string[], waitMs: number): Promise<{ ok: boolean; out: string } | "running"> {
  return new Promise((done) => {
    const child = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "--import", "tsx", join(process.cwd(), "sync", "cli.ts"), ...args], {
      cwd: process.cwd(), detached: true, windowsHide: true, stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, NODE_OPTIONS: "" },
    });
    let out = "";
    child.stdout.on("data", (d) => (out += String(d)));
    // A dashboard that closes must not take a running sync with it.
    child.stdout.on("error", () => {});
    child.unref();
    const timer = setTimeout(() => done("running"), waitMs);
    child.on("error", () => (clearTimeout(timer), done({ ok: false, out: "Dayline could not start the command." })));
    child.on("exit", (code) => (clearTimeout(timer), done({ ok: code === 0, out })));
  });
}
const lastLine = (out: string) => out.trim().split("\n").find((l) => /did not|should|does not|missing|not in|holds no|already/i.test(l)) ?? out.trim().split("\n")[0] ?? "";

export async function syncNow(_: Result): Promise<Result> {
  const r = await command(["sync"], 20_000);
  revalidatePath("/", "layout");
  if (r === "running") return { ok: true, text: "Still syncing. This page updates by itself." };
  return r.ok ? { ok: true, text: /already running|not connected|Nothing is connected|waiting/.test(r.out) ? lastLine(r.out) : "Synced just now." } : { ok: false, text: "Something needs attention. See the rows below." };
}

export async function reconnect(_: Result, form: FormData): Promise<Result> {
  const id = form.get("id");
  if (!isSource(id)) return null;
  const kind = sources[id].reconnect;
  const args = ["connect", id, "--again", ...(kind === "key" ? ["--days", String(Number(form.get("days")) || "")] : [])];
  // A sign-in takes as long as the person needs, so do not wait for it here.
  const r = await command(args, kind === "browser" ? 4000 : 20_000);
  revalidatePath("/", "layout");
  if (r === "running") return { ok: true, text: kind === "browser" ? `Finish on ${sources[id].name}’s page. This page updates by itself.` : "Connected. Still loading." };
  return r.ok ? { ok: true, text: "Connected." } : { ok: false, text: lastLine(r.out) };
}

/** The link is taken from the clipboard by the command, so it never passes through this page. */
export async function connectCalendar(_: Result, form: FormData): Promise<Result> {
  const called = String(form.get("name") ?? "").trim().slice(0, 40);
  const r = await command(["connect", "calendar", "--again", `--called=${called}`], 60_000);
  revalidatePath("/", "layout");
  if (r === "running") return { ok: true, text: "Still reading it. This page updates by itself." };
  return r.ok ? { ok: true, text: "Connected." } : { ok: false, text: r.out.trim().split("\n")[0] ?? "" };
}

export async function deleteCalendar(form: FormData) {
  removeCalendar(realDb(), String(form.get("id")));
  revalidatePath("/", "layout");
}

export async function saveSettings(_: Result, form: FormData): Promise<Result> {
  const { db, settings } = load();
  writeSettings(db, parseSettings(form, settings));
  revalidatePath("/", "layout");
  return { ok: true, text: "Saved." };
}

export async function setMode(form: FormData) {
  const value = form.get("mode") === "demo" ? "demo" : "real";
  realDb().upsert("setting", ["key"], { key: "mode", value });
  revalidatePath("/", "layout");
}

export async function connectAssistant(_: Result, form: FormData): Promise<Result> {
  const id = form.get("id");
  if (!isAssistant(id) || !assistants[id].button) return null;
  const wrong = await tryAssistant(id);
  if (wrong) return { ok: false, text: wrong };
  revalidatePath("/", "layout");
  return { ok: true, text: "Connected." };
}

/** Forgets the choice, and deletes the key when there is one. */
export async function disconnectAssistant() {
  const old = readAssistant();
  saveAssistant(null);
  if (old && !assistants[old.id].button) writeSecret(`assistant:${old.id}`, null);
  revalidatePath("/", "layout");
}
