import assert from "node:assert/strict";
import { copyFileSync, existsSync, readdirSync, writeFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { addDays } from "../../lib/date";
import { Db } from "../../lib/db/open";
import { Brand, TODAY } from "./brands";
import { makeHome } from "./setup";

const brand = new Brand("garmin");
before(() => brand.start());
after(brand.stop);

const counts = (h: ReturnType<typeof makeHome>) => h.query("SELECT (SELECT count(*) FROM daily) AS d, (SELECT count(*) FROM sleep) AS s, (SELECT count(*) FROM workout) AS w")[0];
async function connected() {
  const h = makeHome();
  h.env.DAYLINE_TEST_GARMIN = brand.url;
  h.copy(brand.key);
  return h;
}

test("a first load stopped halfway resumes with nothing twice and nothing missing", async () => {
  const [whole, cut, killed] = [await connected(), await connected(), await connected()];
  assert.equal((await whole.run("connect", "garmin", "--again", "--days", "365")).code, 0);

  // The brand goes away partway.
  brand.requests = [];
  brand.dieAfter = 22;
  assert.equal((await cut.run("connect", "garmin", "--again", "--days", "365")).code, 1);
  brand.dieAfter = Infinity;
  assert.notDeepEqual(counts(cut), counts(whole));
  assert.equal((await cut.run("sync")).code, 0);
  assert.deepEqual(counts(cut), counts(whole));

  // The program is killed outright, as when a laptop runs flat.
  brand.requests = [];
  const child = killed.start("connect", "garmin", "--again", "--days", "365");
  const gone = new Promise((done) => child.on("exit", done));
  while (brand.requests.length < 18) await new Promise((done) => setTimeout(done, 1));
  child.kill("SIGKILL");
  await gone;
  assert.notDeepEqual(counts(killed), counts(whole));
  assert.equal((await killed.run("sync")).code, 0);
  assert.deepEqual(counts(killed), counts(whole));
});

test("two syncs at once: the second one stops", async () => {
  const h = await connected();
  await h.run("connect", "garmin", "--again", "--days", "365");
  const both = await Promise.all([h.run("sync"), h.run("sync"), h.run("sync")]);
  assert.ok(both.every((r) => r.code === 0));
  assert.ok(both.some((r) => /already running/.test(r.out)));
});

test("three weeks away are caught up in one run", async () => {
  const h = await connected();
  await h.run("connect", "garmin", "--again", "--days", "365");
  const full = counts(h);
  const db = new Db(h.file("dayline.sqlite"));
  const back = addDays(TODAY, -21);
  for (const t of ["daily", "sleep", "workout"]) db.run(`DELETE FROM ${t} WHERE date > ?`, back);
  const { progress } = db.get<{ progress: string }>("SELECT progress FROM source")!;
  db.run("UPDATE source SET progress = ?", JSON.stringify({ ...(JSON.parse(progress) as object), through: back }));
  db.close();
  assert.equal((await h.run("sync")).code, 0);
  assert.deepEqual(counts(h), full);
});

test("backups keep the newest 7, and yesterday’s opens in a test copy", async () => {
  const h = await connected();
  await h.run("connect", "garmin", "--again", "--days", "365");
  await h.run("sync");
  const today = h.file("backups", `dayline-${TODAY}.sqlite`);
  assert.ok(existsSync(today));
  // Pretend the last nine days were each backed up, and today not yet.
  for (let n = 1; n <= 9; n++) copyFileSync(today, h.file("backups", `dayline-${addDays(TODAY, -n)}.sqlite`));
  writeFileSync(h.file("backups", "mine.txt"), "not a backup, so never deleted");
  await import("node:fs").then((fs) => fs.rmSync(today));
  await h.run("sync");
  const kept = readdirSync(h.file("backups")).sort();
  assert.equal(kept.filter((f) => f.endsWith(".sqlite")).length, 7);
  assert.ok(kept.includes("mine.txt"));

  const copy = makeHome();
  copy.env.DAYLINE_TEST_GARMIN = brand.url;
  copyFileSync(h.file("backups", `dayline-${addDays(TODAY, -1)}.sqlite`), copy.file("dayline.sqlite"));
  const { out } = await copy.run("doctor");
  assert.match(out, /The database is healthy/);
  assert.match((await copy.run("check")).out, /Garmin\. Compare these/);
});
