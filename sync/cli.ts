import { appendFileSync, existsSync, mkdirSync, renameSync, statSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { addDays, clock, hourOf, longDate, toLocalIso } from "@/lib/date";
import { assistantIds, assistants, GEMINI_KEY_PAGE, isAssistant, type AssistantId } from "@/lib/assistant";
import { checkUrl, connectAssistant, saveAssistant, tryOut } from "@/lib/assistant/run";
import { realDb } from "@/lib/db";
import type { Db } from "@/lib/db/open";
import { inHome } from "@/lib/db/paths";
import { hm } from "@/lib/format";
import { GARMIN_KEY_PAGE, isSource, sourceIds, sources, type SourceId } from "@/lib/sources";
import { backUp } from "./backup";
import { clearClipboard, openPage, readClipboard } from "./computer";
import { doctor } from "./doctor";
import { askAgain, markConnected, syncSource, type SourceRow } from "./engine";
import { lock } from "./lock";
import { connectCalendar, syncCalendars } from "./calendars";
import { calendarHelp, readCalendars } from "@/lib/calendars";
import { isScheduled, schedule, unschedule } from "./schedule";
import { connectFolder, dayFiles, likelyFolders } from "./sources/apple";
import { connectCoros } from "./sources/coros";
import { connectGarmin } from "./sources/garmin";
import { readSecret, writeSecret } from "./secrets";
import { connectWhoop, savedWhoopApp, WHOOP_APPS, WHOOP_REDIRECT } from "./sources/whoop";

class Stop extends Error {}

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    again: { type: "boolean" }, // from the dashboard: no questions, reuse what is saved or copied
    days: { type: "string" },
    folder: { type: "string" },
    called: { type: "string" }, // a name for a calendar
    model: { type: "string" }, // for an assistant on this computer
  },
});
const [command, name] = positionals;

// The dashboard may close while a sync it started is still running.
process.stdout.on("error", () => {});
const say = (text = "") => console.log(text);
function log(text: string) {
  mkdirSync(inHome("logs"), { recursive: true });
  const file = inHome("logs", "sync.log");
  if (existsSync(file) && statSync(file).size > 500_000) renameSync(file, inHome("logs", "sync.old.log"));
  appendFileSync(file, `${toLocalIso(Date.now()).slice(0, 19)}  ${text}\n`);
}

async function ask(question: string) {
  if (!process.stdin.isTTY) throw new Stop("Run this one yourself in a terminal: it asks you a few things on the way.");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

/** Takes a copied key without showing it, then empties the clipboard. */
function copied(what: string) {
  const text = readClipboard();
  if (!text || /\s/.test(text) || text.length < 8 || text.length > 4000) throw new Stop(`The clipboard does not hold ${what}. Copy it on the brand’s page, then run this again.`);
  clearClipboard();
  return text;
}

async function runSync(db: Db, ids: SourceId[], force = false) {
  let allOk = true;
  for (const id of ids) {
    const { ok, line } = await syncSource(db, id, { force, say: process.stdout.isTTY ? say : undefined });
    say(line);
    log(line);
    allOk &&= ok;
  }
  return allOk;
}

async function sync() {
  const db = realDb();
  const free = await lock();
  if (!free) return void say("Another sync is already running, so this one stopped.");
  try {
    if (backUp(db)) log("Backup made.");
    const ids = db.all<{ id: SourceId }>("SELECT id FROM source ORDER BY connected_at, id").map((s) => s.id).filter((id) => !name || id === name);
    const calendars = name ? [] : readCalendars(db);
    if (!ids.length && !calendars.length) return void say(name ? `${name} is not connected. Run: npm run connect ${name}` : "Nothing is connected yet. Run: npm run connect");
    if (!(await runSync(db, ids))) process.exitCode = 1;
    for (const { ok, line } of calendars.length ? await syncCalendars(db) : []) {
      say(line);
      log(line);
      if (!ok) process.exitCode = 1;
    }
  } finally {
    free();
  }
}

/** Your own calendar, read only. The link is as good as a key, so it is handled like one. */
async function connectOwnCalendar() {
  let called = values.called?.trim();
  if (!values.again) {
    say("Copy your calendar’s private link. Dayline only reads it.\n");
    for (const h of calendarHelp) say(`${h.name}: ${h.url}\n  ${h.steps}\n`);
    called ||= await ask("A name for this calendar, such as Work: ");
    await ask("When the link is copied, press Enter here. It will not be shown. ");
  }
  const free = await lock(15_000);
  if (!free) throw new Stop("A sync is still running. Try again in a few minutes.");
  try {
    const n = await connectCalendar(realDb(), (called || "My calendar").slice(0, 40), copied("a calendar link"));
    say(`Your calendar is connected, with ${n} entries. They appear on the Calendar screen.`);
    if (isScheduled() === "no") say("To keep it up to date by itself, run: npm run schedule");
  } finally {
    free();
  }
}

/** An assistant is optional: Dayline makes plans without one. */
async function connectHelper(id: AssistantId) {
  const info = assistants[id];
  if (id === "claude" || id === "codex" || id === "local") {
    say(`Trying ${info.name}. This can take a minute.`);
    const wrong = await connectAssistant(id, values.model);
    if (wrong) throw new Stop(wrong);
  } else {
    const owner = `assistant:${id}` as const;
    const old = readSecret<object>(owner) ?? null;
    let url: string | undefined;
    let model: string | undefined;
    if (id === "gemini") {
      if (!values.again) {
        say("1. Sign in on the page that opens and create an API key.\n2. Copy it.\n");
        openPage(GEMINI_KEY_PAGE);
        await ask("When it is copied, press Enter here. It will not be shown. ");
      }
      writeSecret(owner, { key: copied("the key") });
    } else {
      const address = checkUrl(await ask("The service’s address, usually ending in /v1: "));
      if (typeof address === "string") throw new Stop(address);
      url = address.href.replace(/\/+$/, "");
      model = await ask("The name of the model: ");
      if (!model) throw new Stop("A model name is needed. The service lists them.");
      const needsKey = (await ask("Copy the key and press Enter here. If it needs none, type no. ")).toLowerCase() !== "no";
      writeSecret(owner, needsKey ? { key: copied("the key"), url } : null);
    }
    const config = { id, url, model };
    say("Trying it. This can take a minute.");
    const wrong = await tryOut(config);
    if (wrong) {
      writeSecret(owner, old);
      throw new Stop(wrong);
    }
    saveAssistant(config);
  }
  say(`${info.name} is connected. It is used only when you press Ask on the Today or Plan screen${info.away ? `, and what is planned and what you wrote then go to ${info.goes}` : ". Nothing leaves this computer"}.`);
}

async function connect() {
  if (isAssistant(name)) return connectHelper(name);
  if (name === "calendar") return connectOwnCalendar();
  if (!isSource(name)) {
    say("Choose what to connect:\n");
    for (const id of sourceIds) say(`  npm run connect ${id.padEnd(8)} ${sources[id].name}. ${sources[id].gives}`);
    say("\nOther bands: if yours can save to Apple Health on an iPhone, choose apple.");
    say("\nOptional, to see your own events beside your workouts:\n\n  npm run connect calendar Google, Outlook or Apple. Only read, never changed.");
    say("\nOptional, to add events, ask about your data and change plans in your own words:\n");
    for (const id of assistantIds) say(`  npm run connect ${id.padEnd(8)} ${assistants[id].name}. ${assistants[id].how}`);
    return;
  }
  const db = realDb();
  const info = sources[name];
  let expiry: string | null = null;

  // Held while signing in too: a sync at the same moment could save an old sign-in over the new one.
  const free = await lock(60_000);
  if (!free) throw new Stop("A sync is still running. Try again in a few minutes.");
  try {
    if (name === "whoop") {
      let app = values.again ? savedWhoopApp() : undefined;
      if (values.again && !app) throw new Stop("Run this in a terminal first: npm run connect whoop");
      if (!app) {
        say(`WHOOP gives each person their own free developer app.\n\n1. Sign in on the page that opens and create an app. Any name works.\n2. Set its redirect URL to exactly: ${WHOOP_REDIRECT}\n3. Tick these: read:recovery, read:cycles, read:sleep, read:workout and offline.\n`);
        openPage(WHOOP_APPS);
        await ask("Copy the Client ID, then press Enter here. ");
        const clientId = copied("the Client ID");
        await ask("Now copy the Client Secret, then press Enter here. It will not be shown. ");
        app = { clientId, clientSecret: copied("the Client Secret") };
      }
      say("Opening WHOOP. Sign in there and choose Allow.");
      await connectWhoop(app);
    } else if (name === "coros") {
      say("Opening COROS. Sign in there and choose Allow.\nCOROS’s permission also covers making changes, but Dayline only ever reads.");
      await connectCoros();
    } else if (name === "garmin") {
      let days = Number(values.days);
      if (!values.again) {
        say("1. Sign in on the page that opens.\n2. Create a personal API key. One year is the least work.\n3. Press Copy. Garmin shows the key only once.\n");
        openPage(GARMIN_KEY_PAGE);
        days = Number(await ask("How many days did you choose? (30, 90, 180 or 365) "));
        await ask("Copy the key, then press Enter here. It will not be shown. ");
      }
      if (![30, 90, 180, 365].includes(days)) throw new Stop("The number of days should be 30, 90, 180 or 365.");
      await connectGarmin(copied("the key"));
      expiry = addDays(toLocalIso(Date.now()).slice(0, 10), days);
    } else {
      if (!values.again && !values.folder) {
        if (name === "oura") say("First, in the Oura app: Settings, then Apple Health, and turn everything on.\n");
        say("On the iPhone, in Health Auto Export (automatic export needs its paid plan):\n");
        say("1. Add an automation: type iCloud Drive, data Health Metrics, format JSON, version 2, period Day.");
        say("2. Add a second one the same way for Workouts, with route data and workout metrics on.");
        say("3. Run both once by hand.\n\nOn this computer, iCloud Drive must be on.\n");
        await ask("When both have run, press Enter here. ");
      }
      const folder = values.folder ?? likelyFolders()[0];
      if (!folder || !existsSync(folder)) throw new Stop(`The export folder is not in iCloud Drive yet. If it is somewhere else, run: npm run connect ${name} -- --folder "/the/folder"`);
      if (!dayFiles(folder).length) throw new Stop("The folder is there, but it holds no daily files yet. Run both automations on the phone, wait a minute, and try again.");
      connectFolder(name, folder);
    }
    markConnected(db, name, expiry);
    say(`${info.name} is connected. Loading your last 12 months. You can stop this at any time, and it will pick up where it left off.\n`);
    if (!(await runSync(db, [name], true))) process.exitCode = 1;
    check(db);
    if (isScheduled() === "no") say("\nTo keep it up to date by itself, run: npm run schedule");
  } finally {
    free();
  }
}

/** Fetches routes now, and says what became of each one. */
async function routes() {
  const db = realDb();
  const free = await lock();
  if (!free) return void say("A sync is running. Try again when it has finished.");
  try {
    const ids = db.all<{ id: SourceId }>("SELECT id FROM source ORDER BY connected_at, id").map((s) => s.id);
    if (!ids.length) return void say("Nothing is connected yet. Run: npm run connect");
    for (const id of ids) {
      if (id === "whoop" || id === "oura") {
        say(`${sources[id].name} does not share GPS routes.`);
        continue;
      }
      if (id !== "apple") askAgain(db, id);
      await runSync(db, [id], true);
      const n = (where: string) => db.get<{ n: number }>(`SELECT count(*) AS n FROM workout WHERE source = ? AND ${where}`, id)!.n;
      say(`\n${sources[id].name}\n  Workouts:              ${n("1")}\n  With a distance:       ${n("distance_m > 0")}\n  Routes ready:          ${n("route_state = 'done'")}\n  Waiting:               ${n("route_state = 'wanted'")}\n  Recorded without GPS:  ${n("route_state = 'none'")}\n  Could not be read:     ${n("route_state = 'unread'")}`);
      if (n("route_state = 'wanted'") && n("route_state = 'done'")) say("  More arrive with each hourly sync, or run this again now.");
    }
  } finally {
    free();
  }
}

/** The last 3 days exactly as stored, to hold next to the brand's own app. */
function check(db: Db) {
  const today = toLocalIso(Date.now()).slice(0, 10);
  const ids = db.all<SourceRow>("SELECT * FROM source ORDER BY connected_at, id").map((s) => s.id);
  if (!ids.length) return void say("Nothing is connected yet. Run: npm run connect");
  for (const id of ids) {
    say(`\n${sources[id].name}. Compare these with your watch app:\n`);
    say("Day                        Asleep     HRV      Resting HR   Workouts");
    for (const date of [0, -1, -2].map((n) => addDays(today, n))) {
      const d = db.get<{ hrv: number | null; resting_hr: number | null }>("SELECT hrv, resting_hr FROM daily WHERE date = ? AND source = ?", date, id);
      const s = db.get<{ asleep: number | null }>("SELECT asleep FROM sleep WHERE date = ? AND source = ?", date, id);
      const w = db.all<{ name: string; duration_s: number; start: string }>("SELECT name, duration_s, start FROM workout WHERE date = ? AND source = ? ORDER BY start", date, id);
      const cell = (v: string | null, width: number) => (v ?? "-").padEnd(width);
      say(cell(longDate(date), 27) + cell(s?.asleep ? hm(s.asleep) : null, 11) + cell(d?.hrv ? `${Math.round(d.hrv)} ms` : null, 9) + cell(d?.resting_hr ? `${Math.round(d.resting_hr)} bpm` : null, 13) + (w.map((x) => `${x.name}, ${hm(x.duration_s / 60)} at ${clock(hourOf(x.start))}`).join("; ") || "-"));
    }
  }
}

const commands: Record<string, () => unknown> = {
  sync,
  connect,
  routes,
  check: () => check(realDb()),
  async doctor() {
    const marks = { ok: "ok  ", warn: "note", bad: "FIX " };
    const list = await doctor(realDb());
    for (const c of list) say(`${marks[c.state]}  ${c.text}${c.fix ? `\n      ${c.fix}` : ""}`);
    if (list.some((c) => c.state === "bad")) process.exitCode = 1;
  },
  schedule() {
    if (schedule()) say(`Done. Dayline now syncs every hour, and the dashboard starts when you sign in:\nhttp://127.0.0.1:${process.env.DAYLINE_PORT ?? "4321"}`);
  },
  unschedule() {
    unschedule();
    say("The schedule is off. Your data is untouched.");
  },
};

try {
  const run = commands[command ?? ""];
  if (!run) throw new Stop(`Commands: ${Object.keys(commands).join(", ")}`);
  await run();
} catch (error) {
  // Only the sentence: a stack trace or an address could carry something private.
  say(error instanceof Error ? error.message : "Something went wrong.");
  if (!(error instanceof Stop)) log(`${command}: ${error instanceof Error ? error.message : "failed"}`);
  process.exitCode = 1;
}
