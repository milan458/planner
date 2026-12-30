import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { after, before, test } from "node:test";
import { addDays, dateRange } from "../../lib/date";
import { Brand, FIRST, TODAY, truth } from "./brands";
import { makeHome } from "./setup";

const brand = new Brand("garmin");
const home = makeHome();
before(async () => {
  await brand.start();
  home.env.DAYLINE_TEST_GARMIN = brand.url;
});
after(brand.stop);

const source = (h = home) => h.query<{ state: string; message: string | null; key_expiry: string; retry_after: string | null; last_success: string }>("SELECT * FROM source")[0]!;

test("a wrong key is refused and never saved or shown", async () => {
  home.copy("not-the-right-key");
  const { code, out } = await home.run("connect", "garmin", "--again", "--days", "90");
  assert.equal(code, 1);
  assert.match(out, /did not accept the key/);
  assert.doesNotMatch(out, /not-the-right-key/);
  assert.equal(home.query("SELECT * FROM source").length, 0);
});

test("the copied key connects, loads 12 months, and is never shown", async () => {
  home.copy(brand.key);
  const { code, out } = await home.run("connect", "garmin", "--again", "--days", "90");
  assert.equal(code, 0, out);
  assert.ok(!out.includes(brand.key), "the key was printed");
  assert.ok(!readFileSync(home.file("logs", "sync.log"), "utf8").includes(brand.key), "the key was logged");
  assert.equal(home.clipboard().trim(), "");
  assert.equal(statSync(home.file("secrets.json")).mode & 0o777, 0o600);
  assert.equal(source().key_expiry, addDays(TODAY, 90));
});

test("every stored value matches, and a day without the watch is a gap", () => {
  const daily = home.query<{ date: string; hrv: number | null; resting_hr: number | null; steps: number | null }>("SELECT * FROM daily");
  const sleep = home.query<{ date: string; deep: number; rem: number; light: number; awake: number; start: string; end: string }>("SELECT * FROM sleep");
  for (const date of dateRange(FIRST, TODAY)) {
    const t = truth(date);
    const d = daily.find((r) => r.date === date);
    const s = sleep.find((r) => r.date === date);
    if (t.noWatch) {
      assert.equal(d?.hrv ?? null, null);
      assert.equal(d?.steps ?? null, null);
      assert.equal(s, undefined);
      continue;
    }
    assert.deepEqual([d?.hrv, d?.resting_hr, d?.steps], [t.hrv, t.rhr, t.steps], date);
    assert.deepEqual([s?.deep, s?.rem, s?.light, s?.awake], [t.deep, t.rem, t.light, t.awake], date);
    assert.equal(s?.start, `${addDays(date, -1)}T23:00:00-05:00`);
    assert.equal(s?.end, `${date}T06:30:00-05:00`);
  }
  assert.equal(home.query("SELECT * FROM workout").length, dateRange(FIRST, TODAY).filter((d) => truth(d).workout).length);
});

test("routes are read from the FIT files", () => {
  const [p] = home.query<{ n: number; lat: number; lon: number }>("SELECT count(*) AS n, min(lat) AS lat, min(lon) AS lon FROM route_point GROUP BY workout_id LIMIT 1");
  assert.equal(p!.n, 300);
  assert.ok(Math.abs(p!.lat - 40.77) < 1e-4 && Math.abs(p!.lon + 73.97) < 1e-4);
});

test("syncing twice in a row changes nothing", async () => {
  // Routes keep loading a few per run, so finish those first.
  while (home.query("SELECT 1 FROM workout WHERE route_state = 'wanted'").length) assert.equal((await home.run("sync")).code, 0);
  const before = home.dump();
  assert.equal((await home.run("sync")).code, 0);
  assert.equal((await home.run("sync")).code, 0);
  assert.deepEqual(home.dump(), before);
});

test("an outage loses nothing, and the next run catches up", async () => {
  const before = home.dump();
  brand.mood = "down";
  const { code, out } = await home.run("sync");
  assert.equal(code, 1);
  assert.match(out, /Nothing was lost/);
  assert.deepEqual(home.dump(), before);
  assert.equal(source().state, "connected");
  brand.mood = "fine";
  assert.equal((await home.run("sync")).code, 0);
  assert.equal(source().message, null);
});

test("no network at all behaves the same", async () => {
  const before = home.dump();
  const { code } = await (async () => {
    home.env.DAYLINE_TEST_GARMIN = "http://127.0.0.1:9";
    return home.run("sync");
  })();
  home.env.DAYLINE_TEST_GARMIN = brand.url;
  assert.equal(code, 1);
  assert.deepEqual(home.dump(), before);
  assert.equal((await home.run("sync")).code, 0);
});

test("a rate limit is respected until the time they gave", async () => {
  brand.mood = "limit";
  await home.run("sync");
  assert.ok(Date.parse(source().retry_after!) > Date.now() + 25 * 60_000);
  brand.mood = "fine";
  const asked = brand.requests.length;
  assert.match((await home.run("sync")).out, /waiting until/);
  assert.equal(brand.requests.length, asked);
});

test("a key that stops working keeps the old data and asks to reconnect", async () => {
  const copy = home.dump();
  brand.mood = "key";
  home.copy(brand.key);
  await home.run("connect", "garmin", "--again", "--days", "30");
  brand.mood = "fine";
  home.copy(brand.key);
  assert.equal((await home.run("connect", "garmin", "--again", "--days", "30")).code, 0);
  brand.mood = "key";
  assert.equal((await home.run("sync")).code, 1);
  assert.equal(source().state, "reconnect");
  assert.deepEqual(home.dump(), copy);
  // Further runs leave the brand alone until the user has fixed it.
  const asked = brand.requests.length;
  await home.run("sync");
  assert.equal(brand.requests.length, asked);
  brand.mood = "fine";
});

test("the doctor explains what is wrong", async () => {
  const { out, code } = await home.run("doctor");
  assert.equal(code, 1);
  assert.match(out, /Garmin needs reconnecting/);
  assert.match(out, /newest backup opens/);
});
