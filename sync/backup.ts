import { chmodSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { toLocalIso } from "@/lib/date";
import type { Db } from "@/lib/db/open";
import { inHome } from "@/lib/db/paths";

const KEEP = 7;
const NAME = /^dayline-\d{4}-\d{2}-\d{2}\.sqlite$/;
export const backupFolder = () => inHome("backups");
export const backups = () => (existsSync(backupFolder()) ? readdirSync(backupFolder()).filter((f) => NAME.test(f)).sort() : []);

/** One complete copy a day, keeping the newest 7. Safe while the dashboard is open. */
export function backUp(db: Db, today = toLocalIso(Date.now()).slice(0, 10)): boolean {
  mkdirSync(backupFolder(), { recursive: true, mode: 0o700 });
  const file = join(backupFolder(), `dayline-${today}.sqlite`);
  if (existsSync(file)) return false;
  // Made under another name first, so a half-written copy is never mistaken for a backup.
  const draft = `${file}.new`;
  rmSync(draft, { force: true });
  db.run("VACUUM INTO ?", draft);
  if (process.platform !== "win32") chmodSync(draft, 0o600);
  renameSync(draft, file);
  for (const old of backups().slice(0, -KEEP)) rmSync(join(backupFolder(), old));
  return true;
}
