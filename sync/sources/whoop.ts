import { randomBytes } from "node:crypto";
import { addDays } from "@/lib/date";
import { atOffset, longestPerDate, minutes, reading, tidyName, workoutType } from "../convert";
import { AuthError, baseUrl, refused, request } from "../http";
import { signIn, PORT } from "../oauth";
import { readSecret, writeSecret } from "../secrets";
import type { Reader } from "../types";

// WHOOP API v2: https://developer.whoop.com/api
const base = () => baseUrl("WHOOP", "https://api.prod.whoop.com");
export const WHOOP_APPS = "https://developer-dashboard.whoop.com";
export const WHOOP_REDIRECT = `http://localhost:${PORT}/callback`;
const SCOPES = "offline read:recovery read:cycles read:sleep read:workout";

type App = { clientId: string; clientSecret: string };
type Secret = App & { access: string; refresh: string; expires: number };

async function token(app: App, params: Record<string, string>): Promise<Secret> {
  const res = await request(`${base()}/oauth/oauth2/token`, {
    method: "POST", body: new URLSearchParams({ client_id: app.clientId, client_secret: app.clientSecret, ...params }),
  });
  if (!res.ok) throw res.status < 500 ? new AuthError("WHOOP did not accept the saved sign-in.") : refused(res, "WHOOP");
  const t = (await res.json()) as { access_token: string; refresh_token: string; expires_in: number };
  const secret = { clientId: app.clientId, clientSecret: app.clientSecret, access: t.access_token, refresh: t.refresh_token, expires: Date.now() + t.expires_in * 1000 };
  // The old refresh token died the moment this one was made, so save it before anything else.
  writeSecret("whoop", secret);
  return secret;
}

export const savedWhoopApp = () => readSecret<Secret>("whoop") as App | undefined;

export async function connectWhoop(app: App) {
  const page = new URL(`${base()}/oauth/oauth2/auth`);
  page.search = new URLSearchParams({ response_type: "code", client_id: app.clientId, redirect_uri: WHOOP_REDIRECT, scope: SCOPES }).toString();
  // WHOOP asks for a state of exactly 8 characters.
  const code = await signIn(page, randomBytes(4).toString("hex"), "WHOOP");
  await token(app, { grant_type: "authorization_code", code, redirect_uri: WHOOP_REDIRECT });
}

type Scored = { score_state: string };
type Sleep = Scored & { id: string; cycle_id: number; start: string; end: string; timezone_offset: string; nap: boolean; score?: { stage_summary: Record<string, number>; respiratory_rate?: number } };
type Recovery = Scored & { cycle_id: number; score?: { resting_heart_rate: number; hrv_rmssd_milli: number; spo2_percentage?: number } };
type Workout = Scored & { id: string; start: string; end: string; timezone_offset: string; sport_name?: string; score?: { average_heart_rate: number; max_heart_rate: number; distance_meter?: number; altitude_gain_meter?: number } };
type Cycle = { id: number; step_count?: number };

export function whoop(): Reader {
  let secret = readSecret<Secret>("whoop");
  if (!secret) throw new AuthError("WHOOP is not signed in on this computer.");

  const refresh = async () => (secret = await token(secret!, { grant_type: "refresh_token", refresh_token: secret!.refresh, scope: "offline" }));

  async function list<T>(path: string, from: string, to: string): Promise<T[]> {
    const rows: T[] = [];
    let next: string | undefined;
    do {
      const query = new URLSearchParams({ limit: "25", start: `${from}T00:00:00.000Z`, end: `${to}T00:00:00.000Z`, ...(next && { nextToken: next }) });
      const get = () => request(`${base()}/developer${path}?${query}`, { headers: { authorization: `Bearer ${secret!.access}` }, gapMs: 700 });
      if (secret!.expires < Date.now() + 60_000) await refresh();
      let res = await get();
      if (res.status === 401) {
        await refresh();
        res = await get();
      }
      if (!res.ok) throw refused(res, "WHOOP");
      const page = (await res.json()) as { records: T[]; next_token?: string };
      rows.push(...page.records);
      next = page.next_token || undefined;
    } while (next);
    return rows;
  }

  return {
    id: "whoop",
    chunkDays: 30,
    async read(from, to) {
      // A day of margin on each side: WHOOP filters in UTC, and a night belongs to the day it ends.
      const span = [addDays(from, -1), addDays(to, 2)] as const;
      const sleeps = (await list<Sleep>("/v2/activity/sleep", ...span)).filter((s) => !s.nap && s.score_state === "SCORED" && s.score);
      const recoveries = await list<Recovery>("/v2/recovery", ...span);
      const cycles = await list<Cycle>("/v2/cycle", ...span);
      const workouts = await list<Workout>("/v2/activity/workout", ...span);

      const nights = longestPerDate(
        sleeps.map((s) => {
          const end = atOffset(s.end, s.timezone_offset);
          const stages = s.score!.stage_summary;
          const [deep, rem, light] = ["total_slow_wave_sleep_time_milli", "total_rem_sleep_time_milli", "total_light_sleep_time_milli"].map((k) => minutes(stages[k], 60_000));
          return {
            cycle: s.cycle_id, breathing: reading(s.score!.respiratory_rate),
            date: end.slice(0, 10), start: atOffset(s.start, s.timezone_offset), end,
            deep: deep!, rem: rem!, light: light!, awake: minutes(stages.total_awake_time_milli, 60_000),
            asleep: deep != null && rem != null && light != null ? deep + rem + light : null,
          };
        }),
      );
      return {
        sleep: nights.map(({ cycle: _, breathing: __, ...night }) => night),
        daily: nights.map((n) => {
          // Unscored recoveries are left for the next run.
          const r = recoveries.find((x) => x.cycle_id === n.cycle && x.score_state === "SCORED")?.score;
          return {
            date: n.date, hrv: reading(r?.hrv_rmssd_milli), restingHr: reading(r?.resting_heart_rate), oxygen: reading(r?.spo2_percentage),
            breathing: n.breathing, steps: reading(cycles.find((c) => c.id === n.cycle)?.step_count),
          };
        }),
        workouts: workouts
          .filter((w) => w.score_state === "SCORED")
          .map((w) => ({
            id: w.id, start: atOffset(w.start, w.timezone_offset), type: workoutType(w.sport_name ?? ""), name: tidyName(w.sport_name ?? "Workout"),
            durationS: (Date.parse(w.end) - Date.parse(w.start)) / 1000,
            distanceM: reading(w.score?.distance_meter), ascentM: reading(w.score?.altitude_gain_meter),
            avgHr: reading(w.score?.average_heart_rate), maxHr: reading(w.score?.max_heart_rate), route: false,
          })),
      };
    },
  };
}
