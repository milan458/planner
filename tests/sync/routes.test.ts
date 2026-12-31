import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Db } from "../../lib/db/open";
import { Brand } from "./brands";
import { makeHome } from "./setup";

const brand = new Brand("garmin");
before(() => brand.start());
after(brand.stop);

async function connected() {
  const h = makeHome();
  h.env.DAYLINE_TEST_GARMIN = brand.url;
  h.copy(brand.key);
  const { code, out } = await h.run("connect", "garmin", "--again", "--days", "365");
  assert.equal(code, 0, out);
  return h;
}
const count = (h: ReturnType<typeof makeHome>, state: string) => h.query<{ n: number }>(`SELECT count(*) AS n FROM workout WHERE route_state = '${state}'`)[0]!.n;

test("routes load when Garmin does not say whether there is GPS", async () => {
  brand.gps = "silent";
  const h = await connected();
  assert.equal(count(h, "done"), 25);
  brand.gps = "said";
});

for (const kind of ["gpx", "tcx"] as const)
  test(`routes load from ${kind.toUpperCase()} files`, async () => {
    brand.file = kind;
    const h = await connected();
    brand.file = "fit";
    const [p] = h.query<{ n: number; lat: number; ele: number }>("SELECT count(*) AS n, min(lat) AS lat, min(ele) AS ele FROM route_point GROUP BY workout_id LIMIT 1");
    assert.deepEqual({ ...p }, { n: 60, lat: 40.77, ele: 20 });
  });

for (const kind of ["refused", "down"] as const)
  test(`a file that is ${kind} is reported, breaks nothing else, and is fetched later`, async () => {
    brand.file = kind;
    const h = await connected();
    assert.equal(count(h, "done"), 0);
    assert.equal(count(h, "none"), 0);
    const [s] = h.query<{ state: string; message: string }>("SELECT * FROM source");
    assert.equal(s!.state, "connected");
    assert.match(s!.message, /routes could not be loaded/);
    brand.file = "fit";
    const { out } = await h.run("routes");
    assert.equal(count(h, "done"), 25);
    assert.match(out, /Routes ready: +25/);
  });

test("workouts skipped by the first version are asked for once more", async () => {
  const h = await connected();
  const db = new Db(h.file("dayline.sqlite"));
  db.run("DELETE FROM route_point");
  db.run("UPDATE workout SET route_state = 'none'");
  const { progress } = db.get<{ progress: string }>("SELECT progress FROM source")!;
  const { routeRules: _, ...old } = JSON.parse(progress) as Record<string, unknown>;
  db.run("UPDATE source SET progress = ?", JSON.stringify(old));
  db.close();
  await h.run("sync");
  assert.equal(count(h, "done"), 25);
});
