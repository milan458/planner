import { toLocalIso } from "@/lib/date";
import { minutes, reading, tidyName, workoutType } from "../convert";
import { fileTrack } from "../fit";
import { AuthError, baseUrl, refused, request } from "../http";
import { readSecret, writeSecret } from "../secrets";
import type { Reader } from "../types";

// Garmin Personal API: a key the user makes, swapped for a pass that lasts a day.
const base = () => baseUrl("GARMIN", "https://personal.connectapi.garmin.com");
type Secret = { key: string; pass?: string; passExpires?: number };

async function exchange(key: string): Promise<Secret> {
  const res = await request(`${base()}/personalapitoken-service/personal-api/personal-api-key/token`, { method: "POST", headers: { authorization: `ApiKey ${key}`, accept: "*/*" }, gapMs: 1000 });
  if (!res.ok) throw res.status < 500 ? new AuthError("Garmin did not accept the key.") : refused(res, "Garmin");
  const pass = (await res.text()).trim().replace(/^"|"$/g, "");
  let expires = Date.now() + 3_600_000;
  try {
    expires = (JSON.parse(Buffer.from(pass.split(".")[1]!, "base64url").toString()) as { exp: number }).exp * 1000;
  } catch {
    // Not in the expected form: treat it as good for an hour.
  }
  return { key, pass, passExpires: expires };
}

/** Saved only after Garmin has accepted it. */
export async function connectGarmin(key: string) {
  writeSecret("garmin", await exchange(key));
}

type Summary = { calendarDate: string; movement?: { steps?: { value?: number } }; heartRate?: { restingValue?: number }; respiration?: { avgValue?: number }; pulseOx?: { avgValue?: number } };
type Night = { calendarDate: string; sleepTimeSeconds?: number; deepSleepSeconds?: number; lightSleepSeconds?: number; remSleepSeconds?: number; awakeSleepSeconds?: number; sleepStartTimestampGMT?: number; sleepEndTimestampGMT?: number; sleepStartTimestampLocal?: number; sleepEndTimestampLocal?: number };
type Activity = { activityId: number; activityName?: string; activityType?: { typeKey?: string }; startTimeLocal: string; startTimeGMT: string; distance?: number; duration: number; averageHR?: number; maxHR?: number; elevationGain?: number; hasPolyline?: boolean; startLatitude?: number };

/** Garmin does not always say whether there is a track, so ask for the file unless GPS makes no sense. */
const mayHaveRoute = (a: Activity, kind: string) =>
  a.hasPolyline === true || a.startLatitude != null || (a.hasPolyline == null && (a.distance ?? 0) > 0 && !/indoor|treadmill|virtual|lap_swimming|pool/i.test(kind));

/** Garmin gives the same moment in local time and in UTC. The difference is the offset. */
const localStamp = (local: number, gmt: number) => toLocalIso(gmt, Math.round((local - gmt) / 60_000));
const utc = (text: string) => Date.parse(`${text.replace(" ", "T").replace(/Z$/, "")}Z`);

export function garmin(): Reader {
  let secret = readSecret<Secret>("garmin");
  if (!secret) throw new AuthError("There is no Garmin key on this computer.");
  let renewed = false;

  const renew = async () => {
    renewed = true;
    secret = await exchange(secret!.key);
    writeSecret("garmin", secret);
  };
  async function get(path: string, isFile = false) {
    if (!secret!.pass || (secret!.passExpires ?? 0) < Date.now() + 3_600_000) if (!renewed) await renew();
    const call = () => request(`${base()}${path}`, { headers: { authorization: `Bearer ${secret!.pass}` }, gapMs: 1000 });
    let res = await call();
    if (res.status === 401 && !renewed) {
      await renew();
      res = await call();
    }
    if (!res.ok && isFile && res.status !== 401) throw new Error(`Garmin refused the file (${res.status})`);
    if (!res.ok && res.status !== 404) throw refused(res, "Garmin");
    return res;
  }
  // 204 and 404 both mean "nothing recorded".
  const json = async <T>(path: string) => {
    const res = await get(path);
    return res.status === 200 ? ((await res.json()) as T) : null;
  };

  return {
    id: "garmin",
    chunkDays: 31,
    async read(from, to) {
      const range = `startDate=${from}&endDate=${to}`;
      const summaries = (await json<{ data?: Summary[] }>(`/usersummary-service/v2/dailysummaries?${range}`))?.data ?? [];
      const hrv = (await json<{ hrvSummaries?: { calendarDate: string; lastNightAvg?: number }[] }>(`/hrv-service/hrv/daily/${from}/${to}`))?.hrvSummaries ?? [];
      const nights = (await json<Night[]>(`/sleep-service/sleep/dailySleepSummariesByDate?${range}`)) ?? [];
      const activities: Activity[] = [];
      for (let start = 0; ; start += 100) {
        const page = (await json<Activity[]>(`/activitylist-service/activities/search/activities?start=${start}&limit=100&${range}`)) ?? [];
        activities.push(...page);
        if (page.length < 100) break;
      }
      return {
        daily: [
          ...summaries.map((d) => ({
            date: d.calendarDate, restingHr: reading(d.heartRate?.restingValue), steps: reading(d.movement?.steps?.value),
            breathing: reading(d.respiration?.avgValue), oxygen: reading(d.pulseOx?.avgValue),
          })),
          ...hrv.map((h) => ({ date: h.calendarDate, hrv: reading(h.lastNightAvg) })),
        ],
        sleep: nights.flatMap((n) => {
          const { sleepStartTimestampGMT: s, sleepEndTimestampGMT: e, sleepStartTimestampLocal: sl, sleepEndTimestampLocal: el } = n;
          if (!s || !e || !sl || !el || !reading(n.sleepTimeSeconds)) return [];
          return [{
            date: n.calendarDate, start: localStamp(sl, s), end: localStamp(el, e),
            deep: minutes(n.deepSleepSeconds, 60), rem: minutes(n.remSleepSeconds, 60), light: minutes(n.lightSleepSeconds, 60), awake: minutes(n.awakeSleepSeconds, 60),
            asleep: n.sleepTimeSeconds! / 60,
          }];
        }),
        workouts: activities.map((a) => {
          const kind = a.activityType?.typeKey ?? "";
          return {
            id: String(a.activityId), start: localStamp(utc(a.startTimeLocal), utc(a.startTimeGMT)), type: workoutType(kind), name: a.activityName?.trim() || tidyName(kind),
            durationS: a.duration, distanceM: reading(a.distance), ascentM: reading(a.elevationGain), avgHr: reading(a.averageHR), maxHr: reading(a.maxHR), route: mayHaveRoute(a, kind),
          };
        }),
      };
    },
    route: {
      perRun: 25,
      perDay: 300,
      async read(id) {
        const res = await get(`/download-service/files/activity/${encodeURIComponent(id)}`, true);
        return fileTrack(new Uint8Array(await res.arrayBuffer()));
      },
    },
  };
}
