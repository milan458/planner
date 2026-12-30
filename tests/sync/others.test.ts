import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { addDays, dateRange } from "../../lib/date";
import { byDay, duration, pick, stretches } from "../../sync/sources/coros-text";
import { Brand, FIRST, TODAY, truth } from "./brands";
import { makeHome } from "./setup";

const [whoop, coros] = [new Brand("whoop"), new Brand("coros")];
before(() => Promise.all([whoop.start(), coros.start()]));
after(() => [whoop, coros].forEach((b) => b.stop()));
type Daily = { date: string; hrv: number | null; resting_hr: number | null; steps: number | null; overnight_low: number | null; oxygen: number | null };
type Sleep = { date: string; deep: number | null; rem: number | null; light: number | null; asleep: number; start: string; end: string };

test("WHOOP: sign in, load, and renew with a token that changes every time", async () => {
  const h = makeHome();
  h.env.DAYLINE_TEST_WHOOP = whoop.url;
  writeFileSync(h.file("secrets.json"), JSON.stringify({ whoop: { clientId: whoop.key, clientSecret: whoop.secret } }), { mode: 0o600 });
  whoop.shortLived = true;
  const { code, out } = await h.run("connect", "whoop", "--again");
  assert.equal(code, 0, out);
  assert.ok(!out.includes(whoop.secret) && !out.includes(whoop.access));

  const daily = h.query<Daily>("SELECT * FROM daily");
  const sleep = h.query<Sleep>("SELECT * FROM sleep");
  for (const date of dateRange(addDays(FIRST, 1), TODAY).filter((d) => !truth(d).noWatch)) {
    const t = truth(date);
    const s = sleep.find((r) => r.date === date)!;
    assert.deepEqual([s.deep, s.rem, s.light, s.end], [t.deep, t.rem, t.light, `${date}T06:30:00-05:00`]);
    const d = daily.find((r) => r.date === date)!;
    // Today's recovery has no score yet, so it is a gap.
    assert.deepEqual([d.hrv, d.resting_hr, d.steps], date === TODAY ? [null, null, t.steps] : [t.hrv + 0.25, t.rhr, t.steps]);
  }
  const copy = h.dump();
  assert.equal((await h.run("sync")).code, 0);
  assert.equal((await h.run("sync")).code, 0);
  assert.deepEqual(h.dump(), copy);
});

test("COROS: sign in, follow the region, read text answers, and only ever read", async () => {
  const h = makeHome();
  h.env.DAYLINE_TEST_COROS = coros.url;
  coros.shortLived = true;
  const { code, out } = await h.run("connect", "coros", "--again");
  assert.equal(code, 0, out);
  const daily = h.query<Daily>("SELECT * FROM daily");
  const sleep = h.query<Sleep>("SELECT * FROM sleep");
  for (const date of dateRange(FIRST, TODAY).filter((d) => !truth(d).noWatch)) {
    const t = truth(date);
    const d = daily.find((r) => r.date === date)!;
    assert.deepEqual([d.hrv, d.resting_hr, d.steps], [t.hrv, t.rhr, t.steps], date);
    const s = sleep.find((r) => r.date === date)!;
    assert.deepEqual([s.deep, s.rem, s.light], [t.deep, t.rem, t.light], date);
  }
  const w = h.query<{ distance_m: number; avg_hr: number; max_hr: number; type: string; duration_s: number }>("SELECT * FROM workout LIMIT 1")[0]!;
  assert.deepEqual([w.distance_m, w.avg_hr, w.max_hr, w.type, Math.round(w.duration_s)], [8000, 145, 171, "run", 2500]);
  assert.equal(h.query("SELECT DISTINCT workout_id FROM route_point").length, 5);
  assert.deepEqual([...coros.toolsUsed].filter((t) => !t.startsWith("query")), []);
  const before = h.query("SELECT count(*) AS n FROM workout");
  assert.equal((await h.run("sync")).code, 0);
  assert.deepEqual(h.query("SELECT count(*) AS n FROM workout"), before);
});

test("COROS text in other shapes, and nothing guessed from unclear lines", () => {
  const [d] = byDay("2026-12-29: Avg HRV: 61ms, Baseline HRV: 40 ms");
  assert.equal(pick(d!, /hrv/i), 61);
  assert.equal(pick(byDay("20261229\nHRV normal range: 40-70 ms")[0]!, /hrv/i), null);
  assert.equal(pick(byDay('[{"date":"20261229","avgHrv":61}]')[0]!, /hrv/i), 61);
  assert.equal(byDay("Nothing recorded this week.").length, 0);
  assert.deepEqual(["7h 57min", "7:57", "477 min", "8 hours"].map(duration), [477, 477, 477, 480]);
  assert.equal(stretches("2026-12-30\n23:10 - 23:55 light\n23:55 - 00:40 deep").length, 2);
});

function exports(at: "summed" | "listed", source: string) {
  const root = mkdtempSync(join(tmpdir(), "dayline-icloud-"));
  const day = addDays(TODAY, -1);
  const t = (d: string, clock: string) => `${d} ${clock}:00 -0500`;
  const night = addDays(day, -1);
  const beats = Array.from({ length: 450 }, (_, i) => ({ date: new Date(Date.parse(`${night}T23:00:00Z`) + i * 60_000).toISOString().slice(0, 19).replace("T", " ") + " -0500", Avg: i >= 200 && i < 205 ? 43 : 52, source }));
  const sleep =
    at === "summed"
      ? [{ date: t(day, "00:00"), sleepStart: t(night, "23:00"), sleepEnd: t(day, "06:30"), totalSleep: 7, core: 4, deep: 1.25, rem: 1.75, awake: 0.5, source }]
      : [["Core", night, "23:00", day, "03:00"], ["Deep", day, "03:00", day, "04:15"], ["REM", day, "04:15", day, "06:00"], ["Awake", day, "06:00", day, "06:30"]].map(([value, a, b, c, d]) => ({ startDate: t(a!, b!), endDate: t(c!, d!), qty: 1, value, source }));
  const metrics = [
    { name: "sleep_analysis", units: "hr", data: sleep },
    { name: "heart_rate", units: "count/min", data: beats },
    { name: "heart_rate_variability", units: "ms", data: [{ date: t(day, "03:00"), qty: 60, source }, { date: t(day, "15:00"), qty: 20, source }] },
    { name: "resting_heart_rate", units: "count/min", data: [{ date: t(day, "00:00"), qty: 51, source }] },
    { name: "step_count", units: "count", data: [{ date: t(day, "09:00"), qty: 4000.4, source }, { date: t(day, "17:00"), qty: 3000, source }] },
    { name: "blood_oxygen_saturation", units: "%", data: [{ date: t(day, "02:00"), qty: 0.97, source }] },
  ];
  const route = Array.from({ length: 120 }, (_, i) => ({ latitude: 40.77 + i * 0.0001, longitude: -73.97, altitude: 20, timestamp: `${day} 07:${String(Math.floor(i / 6)).padStart(2, "0")}:${String((i % 6) * 10).padStart(2, "0")} -0500` }));
  const workouts = [{ id: "ABC", name: "Outdoor Run", start: t(day, "07:00"), end: t(day, "07:20"), duration: 1200, distance: { qty: 2.5, units: "mi" }, avgHeartRate: { qty: 141, units: "bpm" }, maxHeartRate: { qty: 160 }, route }];
  writeFileSync(join(root, `HealthAutoExport-${day}.json`), JSON.stringify({ data: { metrics } }));
  // Overlaps with the day before, as real exports do.
  writeFileSync(join(root, `HealthAutoExport-${TODAY}.json`), JSON.stringify({ data: { metrics, workouts } }));
  writeFileSync(join(root, `HealthAutoExport-${night}.json`), '{"data": {"metr'); // still arriving
  return { root, day };
}

for (const shape of ["summed", "listed"] as const) {
  test(`Apple Watch: exports with sleep ${shape}`, async () => {
    const h = makeHome();
    const { root, day } = exports(shape, "Apple Watch");
    const { code, out } = await h.run("connect", "apple", "--folder", root);
    assert.equal(code, 0, out);
    assert.match(out, /still arriving/);
    const s = h.query<Sleep>("SELECT * FROM sleep")[0]!;
    assert.deepEqual([s.date, s.deep, s.rem, s.light, s.asleep], [day, 75, 105, 240, 420]);
    const d = h.query<Daily>(`SELECT * FROM daily WHERE date = '${day}'`)[0]!;
    // HRV is the reading during sleep, not the afternoon one. Steps are not counted twice.
    assert.deepEqual([d.hrv, d.resting_hr, d.steps, d.oxygen, d.overnight_low], [60, 51, 7000, 97, 43]);
    const w = h.query<{ distance_m: number; type: string; route_state: string }>("SELECT * FROM workout")[0]!;
    assert.deepEqual([Math.round(w.distance_m), w.type, w.route_state], [4023, "run", "done"]);
    const copy = h.dump();
    await h.run("sync");
    assert.deepEqual(h.dump(), copy);
  });
}

test("Oura: HRV and resting heart rate are left out, overnight low is worked out", async () => {
  const h = makeHome();
  const { root, day } = exports("summed", "Oura");
  assert.equal((await h.run("connect", "oura", "--folder", root)).code, 0);
  const d = h.query<Daily>(`SELECT * FROM daily WHERE date = '${day}'`)[0]!;
  assert.deepEqual([d.hrv, d.resting_hr, d.overnight_low, d.steps], [null, null, 43, 7000]);
});

test("the Mac and Windows schedules are well formed", () => {
  const h = makeHome();
  const code = `
    import { launchAgent, windowsTask, hiddenRunner } from "./sync/schedule.ts";
    console.log(JSON.stringify(["sync", "dashboard"].map((j) => ({ mac: launchAgent(j), win: windowsTask(j), run: hiddenRunner(j) }))));`;
  const jobs = JSON.parse(execFileSync(process.execPath, ["--disable-warning=ExperimentalWarning", "--import", "tsx", "--input-type=module", "-e", code], { env: h.env as NodeJS.ProcessEnv, encoding: "utf8" })) as { mac: string; win: string; run: string }[];
  for (const j of jobs) {
    const plist = JSON.parse(execFileSync("python3", ["-c", "import plistlib,sys,json; print(json.dumps(plistlib.loads(sys.stdin.buffer.read())))"], { input: j.mac, encoding: "utf8" })) as { ProgramArguments: string[]; RunAtLoad: boolean };
    assert.equal(plist.RunAtLoad, true);
    assert.equal(plist.ProgramArguments[0], process.execPath);
    execFileSync("python3", ["-c", "import sys,xml.dom.minidom as m; m.parseString(sys.stdin.read().replace('UTF-16','UTF-8').encode())"], { input: j.win });
  }
  assert.match(jobs[0]!.mac, /<integer>3600<\/integer>/);
});
