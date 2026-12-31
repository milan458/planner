// Demo data, fixed to one afternoon so filming and screenshots are repeatable.
// It is written to its own database file and read through the same queries and
// formulas as real data. Nothing here is ever shown outside demo mode.
import type { Db } from "@/lib/db/open";
import { addDays, dateRange, weekday } from "@/lib/date";
import { writeSettings, defaults } from "@/lib/settings";
import { trackDistances } from "@/lib/route";
import type { WorkoutType } from "./types";

export const SAMPLE_VERSION = "7";
export const SAMPLE_TODAY = "2026-12-30";
export const SAMPLE_HOUR = 14 + 20 / 60;

const START = "2026-06-01";
/** Lighter history before that, so the 12-month views have something to show. */
const EARLY = "2025-12-20";
// Found by search so that today's readiness is 82, against a usual 77.
const PAST_SLEEP_MEAN = 400;
const LAST_WEEK_SCALE = 0.96;

/** The energy curve drawn in the prototype, 6 AM to 10 PM. Demo mode only. */
export const sampleEnergy = [38, 50, 61, 70, 73, 69, 66, 75, 84, 81, 72, 63, 56, 49, 41, 34, 28];

const hrvTail = [61, 64, 58, 66, 63, 60, 67, 59, 62, 65, 61, 57, 64, 62];
const restingTail = [52, 51, 50, 53, 51, 49, 52, 51, 50, 51, 53, 50, 51, 51.4];
const stepsTail = [6056, 7814, 9767, 4493, 6837, 8400, 2149];

/** Repeatable noise, about -1 to 1. */
function noise(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return (s / 4294967296) * 2 - 1;
  };
}

/** Fills the days before `tail` so that the 60 days before today have exactly this mean and spread. */
function history(days: number, tail: number[], mean: number, sd: number, seed: number) {
  const next = noise(seed);
  const raw = Array.from({ length: days - tail.length }, () => next() + next() * 0.6);
  const known = tail.slice(0, -1);
  const n = 60 - known.length;
  const recent = raw.slice(-n);
  const avg = recent.reduce((a, b) => a + b, 0) / n;
  const spread = recent.reduce((a, b) => a + (b - avg) ** 2, 0);
  const target = (mean * 60 - known.reduce((a, b) => a + b, 0)) / n;
  const left = sd * sd * 59 - known.reduce((a, b) => a + (b - mean) ** 2, 0) - n * (target - mean) ** 2;
  const scale = Math.sqrt(Math.max(0, left) / spread);
  return raw.map((v) => target + (v - avg) * scale).concat(tail);
}

// Waypoints around the park drives of Central Park, New York.
const park: [number, number][] = [
  [40.7689, -73.9797], [40.7712, -73.9776], [40.7745, -73.9752], [40.7779, -73.9727], [40.7812, -73.9702],
  [40.7846, -73.9681], [40.7878, -73.9654], [40.7906, -73.9628], [40.7935, -73.9607], [40.7962, -73.9588],
  [40.7985, -73.9565], [40.7981, -73.9533], [40.7963, -73.9517], [40.7937, -73.9531], [40.7905, -73.9552],
  [40.7873, -73.9571], [40.7842, -73.9594], [40.7811, -73.9621], [40.7781, -73.9641], [40.7749, -73.9664],
  [40.7719, -73.9688], [40.7692, -73.971], [40.7669, -73.9735], [40.7671, -73.9771],
];

function parkRoute(metres: number, paceS: number, phase: number) {
  const fine: { lat: number; lon: number }[] = [];
  for (let i = 0; i < park.length; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => park[(i + k + park.length) % park.length]!) as [number, number][];
    for (let s = 0; s < 16; s++) {
      const t = s / 16;
      const spline = (k: 0 | 1) =>
        0.5 * (2 * b![k] + (c![k] - a![k]) * t + (2 * a![k] - 5 * b![k] + 4 * c![k] - d![k]) * t * t + (3 * b![k] - a![k] - 3 * c![k] + d![k]) * t ** 3);
      fine.push({ lat: spline(0), lon: spline(1) });
    }
  }
  const lap = Array.from({ length: 3 }, () => fine).flat().slice(phase);
  const along = trackDistances(lap);
  const end = along.findIndex((d) => d >= metres);
  let t = 0;
  return lap.slice(0, end + 1).map((p, i) => {
    const at = along[i]! / 1000;
    const pace = paceS * (1 + 0.05 * Math.sin(at * 1.7 + phase) + 0.03 * Math.sin(at * 5.1)) * (at < 1.2 ? 1.08 : 0.99);
    if (i) t += ((along[i]! - along[i - 1]!) / 1000) * pace;
    const ele = 24 + 9 * Math.sin((p.lat - 40.767) * 260) + 5 * Math.sin((p.lon + 73.96) * 700);
    return { ...p, t, ele, pace };
  });
}

type Template = { type: WorkoutType; name: string; min: number; km?: number; pace?: number; hr: number; max: number; at: number };
const week: (Template | null)[] = [
  { type: "strength", name: "Lower body", min: 52, hr: 118, max: 151, at: 18 },
  { type: "run", name: "Easy run", min: 0, km: 7, pace: 345, hr: 141, max: 156, at: 7.25 },
  { type: "run", name: "Intervals", min: 0, km: 8, pace: 312, hr: 157, max: 186, at: 18 },
  { type: "strength", name: "Upper body", min: 48, hr: 112, max: 143, at: 18 },
  null,
  { type: "run", name: "Long run", min: 0, km: 13, pace: 352, hr: 147, max: 165, at: 9 },
  { type: "ride", name: "Easy ride", min: 62, km: 24, hr: 126, max: 148, at: 10.5 },
];

const lowerBody = [["Back squat", 4, 6, 80], ["Romanian deadlift", 3, 8, 70], ["Split squat", 3, 10, 20], ["Calf raise", 3, 15, 40]] as const;
const upperBody = [["Bench press", 4, 6, 60], ["Pull-up", 4, 7, null], ["Overhead press", 3, 8, 37.5], ["Cable row", 3, 10, 50]] as const;

const pad = (n: number) => String(n).padStart(2, "0");
const stamp = (date: string, hour: number) => {
  const m = Math.round(hour * 60);
  return `${date}T${pad(Math.floor(m / 60))}:${pad(m % 60)}:00-05:00`;
};

export function seedSample(db: Db, { sleepMean = PAST_SLEEP_MEAN, lastWeek = LAST_WEEK_SCALE } = {}) {
  const dates = dateRange(START, SAMPLE_TODAY);
  const n = dates.length;
  const hrv = history(n, hrvTail, 62, 6.15, 11);
  const resting = history(n, restingTail, 51.7, 2.31, 23);
  const next = noise(7);

  db.transaction(() => {
    for (const t of ["route_point", "workout", "daily", "sleep", "strength_set", "checkin", "plan_session", "plan", "body", "calendar_event", "calendar", "source", "setting"])
      db.run(`DELETE FROM ${t}`);
    writeSettings(db, { ...defaults, mainSource: "garmin", goalName: "Half marathon", goalDate: "2027-03-21", heightCm: 178 });
    db.upsert("source", ["id"], {
      id: "garmin", state: "connected", connected_at: `${EARLY}T09:00:00-05:00`,
      last_success: `${SAMPLE_TODAY}T14:20:00-05:00`, newest_reading: `${SAMPLE_TODAY}T14:05:00-05:00`, key_expiry: "2027-05-14",
    });

    dates.forEach((date, i) => {
      const back = n - 1 - i;
      const steps = back < 7 ? stepsTail[6 - back]! : Math.round(7600 + next() * 2600);
      db.upsert("daily", ["date", "source"], {
        date, source: "garmin", hrv: Math.round(hrv[i]! * 10) / 10, resting_hr: Math.round(resting[i]! * 10) / 10,
        breathing: Math.round((14.2 + next() * 0.5) * 10) / 10, oxygen: Math.round((96.8 + next()) * 10) / 10, steps,
      });
      // Last night, in minutes: 11:02 PM to 6:53 AM with 27 awake.
      const asleep = back === 0 ? 444 : Math.round(sleepMean + next() * 38);
      const awake = back === 0 ? 27 : Math.round(24 + next() * 9);
      const deep = back === 0 ? 88 : Math.round(asleep * (0.19 + next() * 0.03));
      const rem = back === 0 ? 98 : Math.round(asleep * (0.22 + next() * 0.03));
      const start = back === 0 ? 23 + 2 / 60 : 23.1 + next() * 0.6;
      const end = start + (asleep + awake) / 60 - 24;
      db.upsert("sleep", ["date", "source"], {
        date, source: "garmin",
        start: start >= 24 ? stamp(date, start - 24) : stamp(addDays(date, -1), start), end: stamp(date, end),
        deep, rem, light: asleep - deep - rem, awake, asleep,
      });

      const t = week[weekday(date)];
      if (!t || back === 0) return;
      const scale = (0.86 + 0.14 * (i / n)) * (1 + next() * 0.07) * (back <= 7 ? lastWeek : 1);
      const km = t.km ? Math.round(t.km * scale * 10) / 10 : null;
      const pace = t.pace ? t.pace * (1 + next() * 0.02) : 0;
      const id = `garmin:sample-${date}`;
      const withRoute = t.type === "run" && back <= 21;
      const route = withRoute ? parkRoute(km! * 1000, pace, (i * 37) % 300) : [];
      db.upsert("workout", ["id"], {
        id, source: "garmin", date, start: stamp(date, t.at), type: t.type, name: t.name,
        duration_s: Math.round(route.at(-1)?.t ?? (t.pace ? km! * pace : t.min * scale * 60)),
        distance_m: km && km * 1000, ascent_m: route.length ? Math.round(route.reduce((sum, p, i) => sum + Math.max(0, (p.ele ?? 0) - (route[i - 1]?.ele ?? p.ele ?? 0)), 0)) : km && Math.round(km * 9),
        avg_hr: Math.round(t.hr + next() * 3), max_hr: Math.round(t.max + next() * 2), route_state: withRoute ? "done" : "none",
      });
      route.forEach((p, seq) => db.upsert("route_point", ["workout_id", "seq"], { workout_id: id, seq, ...p }));
      if (t.type === "strength" && back <= 60)
        for (const [exercise, sets, reps, weight_kg] of weekday(date) === 0 ? lowerBody : upperBody)
          db.run("INSERT INTO strength_set (date, workout_id, exercise, sets, reps, weight_kg) VALUES (?,?,?,?,?,?)", date, id, exercise, sets, reps, weight_kg);
    });

    // Its own noise, so the days from START on stay exactly as they were tuned.
    const old = noise(41);
    const early = dateRange(EARLY, addDays(START, -1));
    early.forEach((date, i) => {
      const grown = i / early.length;
      if (i % 37 === 12) return; // a day without the watch
      db.upsert("daily", ["date", "source"], {
        date, source: "garmin", hrv: Math.round(56 + grown * 5 + old() * 6), resting_hr: Math.round(55 - grown * 3 + old() * 2),
        breathing: Math.round((14.3 + old() * 0.5) * 10) / 10, oxygen: 97, steps: Math.round(6900 + grown * 600 + old() * 2400),
      });
      const asleep = Math.round(388 + grown * 12 + old() * 40);
      const deep = Math.round(asleep * (0.18 + old() * 0.03));
      const rem = Math.round(asleep * (0.21 + old() * 0.03));
      const awake = Math.round(25 + old() * 9);
      const start = 23.2 + old() * 0.7;
      db.upsert("sleep", ["date", "source"], {
        date, source: "garmin", start: stamp(start >= 24 ? date : addDays(date, -1), start % 24), end: stamp(date, start + (asleep + awake) / 60 - 24),
        deep, rem, light: asleep - deep - rem, awake, asleep,
      });
      const t = week[weekday(date)];
      if (!t || old() > 0.3 + grown * 0.6) return;
      const scale = 0.72 + 0.13 * grown;
      const km = t.km ? Math.round(t.km * scale * 10) / 10 : null;
      db.upsert("workout", ["id"], {
        id: `garmin:sample-${date}`, source: "garmin", date, start: stamp(date, t.at), type: t.type, name: t.name,
        duration_s: Math.round(t.pace ? km! * t.pace * 1.05 : t.min * scale * 60), distance_m: km && km * 1000, ascent_m: km && Math.round(km * 9),
        avg_hr: t.hr, max_hr: t.max, route_state: "none",
      });
    });

    // Three weeks of check-ins, with two days forgotten.
    for (let back = 21; back > 0; back--) {
      if (back === 3 || back === 11) continue;
      const good = back % 3 !== 0;
      db.upsert("checkin", ["date"], {
        date: addDays(SAMPLE_TODAY, -back), water_ml: (good ? 2400 : 1650) + (back % 4) * 100, protein_g: (good ? 138 : 104) + (back % 5) * 3,
        supplements: JSON.stringify([true, true, good, true]), cups: JSON.stringify([{ t: 8, mg: 95 }, ...(back % 2 ? [{ t: 13.5, mg: 63 }] : []), ...(back % 5 === 0 ? [{ t: 16.5, mg: 95 }] : [])]),
        bedtime: 22.75 + (back % 3) * 0.25, wake: 6.75, energy: good ? 4 : 3,
      });
    }

    // Planned sessions: the last month, today, and the rest of the plan.
    for (const date of dateRange(addDays(SAMPLE_TODAY, -30), addDays(SAMPLE_TODAY, 45))) {
      const t = week[weekday(date)];
      if (!t) continue;
      const isToday = date === SAMPLE_TODAY;
      const done = date < SAMPLE_TODAY;
      const metres = isToday ? 8000 : t.km ? t.km * 1000 : null;
      db.run(
        "INSERT INTO plan_session (date, time, type, title, note, distance_m, duration_s, target_hr, workout_id) VALUES (?,?,?,?,?,?,?,?,?)",
        date, isToday ? 18 : t.at, t.type, isToday ? "Tempo run" : t.name,
        isToday ? "10 minute warm-up, then hold the pace." : null,
        metres, isToday ? 2480 : t.pace ? t.km! * t.pace : t.min * 60, isToday ? 158 : t.type === "run" ? t.hr : null,
        done ? `garmin:sample-${date}` : null,
      );
    }

    // Weighed about once a week, with a few weeks missed.
    for (let back = 176, i = 0; back >= 2; back -= 7, i++)
      if (![6, 7, 15].includes(i)) db.run("INSERT INTO body (date, weight_kg) VALUES (?, ?)", addDays(SAMPLE_TODAY, -back), Math.round((74.6 - i * 0.09 + Math.sin(i * 1.7) * 0.35) * 10) / 10);

    db.upsert("checkin", ["date"], {
      date: SAMPLE_TODAY, water_ml: 1400, protein_g: 92, supplements: "[true,false,false,false]",
      cups: JSON.stringify([{ t: 8, mg: 95 }, { t: 12.5, mg: 63 }]), bedtime: 22.75, wake: 6.75, energy: 4,
    });
    // A few things from a pretend calendar of one's own, one of them in the way of a run.
    db.upsert("calendar", ["id"], { id: "sample", name: "Personal", added_at: `${EARLY}T09:00:00-05:00`, last_success: `${SAMPLE_TODAY}T14:20:00-05:00` });
    for (const [ahead, start, end, title] of [[-6, null, null, "Family"], [-5, null, null, "Family"], [0, 10, 11, "Dentist"], [1, 20, 23.5, "Party"], [3, 10, 11.5, "Brunch"], [6, 9, 10, "Team call"], [13, 9, 10, "Team call"], [16, 19, 21.5, "Concert"]] as const)
      db.run("INSERT INTO calendar_event (calendar_id, date, start, end, title, free) VALUES ('sample', ?, ?, ?, ?, 0)", addDays(SAMPLE_TODAY, ahead), start, end, title);
    db.upsert("setting", ["key"], { key: "sampleVersion", value: SAMPLE_VERSION });
  });
}
