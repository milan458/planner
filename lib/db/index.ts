import { seedSample, SAMPLE_VERSION } from "@/lib/data/sample";
import { Db } from "./open";
import { inHome } from "./paths";

export type Mode = "demo" | "real";

// One connection per file, kept across hot reloads.
const open = ((globalThis as { daylineDb?: Map<string, Db> }).daylineDb ??= new Map<string, Db>());

function connection(file: string) {
  const path = inHome(file);
  let db = open.get(path);
  if (!db) open.set(path, (db = new Db(path)));
  return db;
}

export const realDb = () => connection("dayline.sqlite");

/** Sample data lives in its own file, so it can never mix with real readings. */
export function demoDb() {
  const db = connection("demo.sqlite");
  const seeded = db.get<{ value: string }>("SELECT value FROM setting WHERE key = 'sampleVersion'")?.value;
  if (seeded !== SAMPLE_VERSION) seedSample(db);
  return db;
}

/** Chosen by hand on the Sources screen; otherwise real as soon as something is connected. */
export function mode(): Mode {
  if (process.env.DAYLINE_DEMO === "1") return "demo";
  const chosen = realDb().get<{ value: string }>("SELECT value FROM setting WHERE key = 'mode'")?.value;
  if (chosen === "demo" || chosen === "real") return chosen;
  return realDb().get("SELECT 1 FROM source UNION ALL SELECT 1 FROM calendar LIMIT 1") ? "real" : "demo";
}

export const currentDb = () => (mode() === "demo" ? demoDb() : realDb());
