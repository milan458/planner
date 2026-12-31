import { existsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { addDays, daysBetween, toLocalIso } from "@/lib/date";
import type { Db } from "@/lib/db/open";
import { home } from "@/lib/db/paths";
import { sources } from "@/lib/sources";
import { readCalendars } from "@/lib/calendars";
import { backupFolder, backups } from "./backup";
import type { SourceRow } from "./engine";
import { isScheduled } from "./schedule";
import { secretsPath } from "./secrets";

type Check = { state: "ok" | "warn" | "bad"; text: string; fix?: string };

const healthy = (file: string) => {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return (db.prepare("PRAGMA integrity_check").get() as { integrity_check: string }).integrity_check === "ok";
  } finally {
    db.close();
  }
};
const isPrivate = (path: string) => process.platform === "win32" || (statSync(path).mode & 0o077) === 0;
const project = join(import.meta.dirname, "..");

/** Looks everything over and says how to fix what is wrong. Changes nothing. */
export async function doctor(db: Db): Promise<Check[]> {
  const out: Check[] = [];
  const add = (ok: boolean, good: string, bad: string, fix: string, level: "warn" | "bad" = "bad") => out.push(ok ? { state: "ok", text: good } : { state: level, text: bad, fix });
  const today = toLocalIso(Date.now()).slice(0, 10);

  const [major = 0, minor = 0] = process.versions.node.split(".").map(Number);
  // 22.13 is the first with its built-in database switched on.
  add(major > 22 || (major === 22 && minor >= 13), `Node ${process.versions.node}`, `Node ${process.versions.node} is too old`, "Install Node 22.13 or newer from nodejs.org.");
  const synced = /[/\\](Desktop|Documents|Downloads|Dropbox|OneDrive|Google Drive|Mobile Documents)([/\\]|$)/i.test(project.replace(homedir(), ""));
  add(!synced, "The project folder is in a good place", "The project folder is somewhere background tasks may be blocked", "Move it directly inside your home folder, then run npm run schedule again.", "warn");
  add(isPrivate(home()), "Your data folder is private to you", "Other people on this computer can open your data folder", `Run: chmod 700 "${home()}"`);
  if (existsSync(secretsPath())) add(isPrivate(secretsPath()), "The key file is private to you", "Other people on this computer can read the key file", `Run: chmod 600 "${secretsPath()}"`);
  add(healthy(db.path), "The database is healthy", "The database is damaged", `Close Dayline and restore the newest file from ${backupFolder()}. The README says how.`);

  const rows = db.all<SourceRow>("SELECT * FROM source ORDER BY connected_at");
  if (!rows.length) out.push({ state: "warn", text: "Nothing is connected yet", fix: "Run npm run connect, followed by your brand." });
  for (const r of rows) {
    const { name, fix } = sources[r.id];
    if (r.state === "reconnect") out.push({ state: "bad", text: `${name} needs reconnecting`, fix });
    else if (!r.last_success) out.push({ state: "warn", text: `${name} has not synced yet`, fix: "Run npm run sync." });
    else {
      const hours = Math.round((Date.now() - Date.parse(r.last_success)) / 3_600_000);
      add(hours < 3, `${name} synced at ${r.last_success.slice(0, 16).replace("T", " ")}`, `${name} last synced ${hours} hours ago`, r.message ?? "Run npm run sync and read what it says.", "warn");
      if (r.message && hours < 3) out.push({ state: "warn", text: `${name}: ${r.message}` });
      if (r.newest_reading && Date.now() - Date.parse(r.newest_reading) > 36 * 3_600_000) out.push({ state: "warn", text: `${name}’s newest reading is from ${r.newest_reading.slice(0, 10)}`, fix: "Open the brand’s phone app so the device uploads." });
    }
    if (r.key_expiry) {
      const left = daysBetween(today, r.key_expiry);
      add(left > 14, `${name}’s key lasts until ${r.key_expiry}`, left < 0 ? `${name}’s key has expired` : `${name}’s key expires in ${left} days`, fix, left < 0 ? "bad" : "warn");
    }
  }

  for (const c of readCalendars(db)) out.push(c.message ? { state: "warn", text: `Your calendar ${c.name}: ${c.message}` } : { state: "ok", text: `Your calendar ${c.name} was read at ${c.last_success?.slice(0, 16).replace("T", " ")}` });

  const last = backups().at(-1);
  if (last) {
    add(healthy(join(backupFolder(), last)), `The newest backup opens (${last})`, `The newest backup is damaged (${last})`, "Delete that file. The next sync makes a new one.");
    add(last >= `dayline-${addDays(today, -2)}.sqlite`, `${backups().length} of 7 backups kept`, "There is no backup from the last two days", "Run npm run sync.", "warn");
  } else out.push({ state: "warn", text: "No backup yet", fix: "The first sync makes one." });

  const scheduled = isScheduled();
  if (scheduled !== "unsupported") add(scheduled === "yes", "The hourly schedule is on", scheduled === "outdated" ? "The schedule points to an older setup" : "The hourly schedule is off", "Run npm run schedule.", "warn");
  const port = process.env.DAYLINE_PORT ?? "4321";
  const answers = await fetch(`http://127.0.0.1:${port}/today`, { signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false);
  add(answers, `The dashboard answers at http://127.0.0.1:${port}`, "The dashboard is not running", "Run npm run schedule, or npm run start in a second window.", "warn");
  return out;
}
