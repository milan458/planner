// Stand-ins for WHOOP, Garmin and COROS, built from their documentation. They
// check what Dayline sends as strictly as the real ones should.
import { createHash, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { Encoder, Profile } from "@garmin/fitsdk";
import { zipSync } from "fflate";
import { addDays, dateRange, toLocalIso } from "../../lib/date";

export const TODAY = toLocalIso(Date.now()).slice(0, 10);
export const FIRST = addDays(TODAY, -365);
const OFFSET = -300; // New York in winter
const DAY = 86_400_000;
const epoch = (date: string, hour: number) => Date.parse(`${date}T00:00:00Z`) + hour * 3_600_000 - OFFSET * 60_000;

/** A fixed, made-up truth both sides can be compared with. */
export const truth = (date: string) => {
  const n = Date.parse(`${date}T00:00:00Z`) / DAY;
  return { hrv: 50 + (n % 17), rhr: 48 + (n % 7), steps: 6000 + (n % 100) * 50, deep: 70 + (n % 20), rem: 90 + (n % 15), light: 230 + (n % 30), awake: n % 25, workout: n % 2 === 0, noWatch: n % 29 === 0 };
};

export function fitFile(start: number, gps = true) {
  // The published types leave out the message fields.
  const encoder = new Encoder() as unknown as { onMesg(num: number, mesg: object): void; close(): Uint8Array };
  const mesg = (Profile as unknown as { MesgNum: Record<string, number> }).MesgNum;
  encoder.onMesg(mesg.FILE_ID!, { type: "activity", manufacturer: "development", product: 0, timeCreated: new Date(start), serialNumber: 1 });
  for (let i = 0; i < 300; i++)
    encoder.onMesg(mesg.RECORD!, {
      timestamp: new Date(start + i * 5000), heartRate: 140, enhancedAltitude: 20 + Math.sin(i / 20) * 5,
      ...(gps && { positionLat: Math.round((40.77 + i * 0.0001) * (2 ** 31 / 180)), positionLong: Math.round((-73.97 + i * 0.00005) * (2 ** 31 / 180)) }),
    });
  return encoder.close();
}

export class Brand {
  requests: { path: string; at: number }[] = [];
  /** key: refuse the sign-in. down: errors. limit: slow down. */
  mood: "fine" | "key" | "down" | "limit" = "fine";
  /** Goes down for good after this many requests. */
  dieAfter = Infinity;
  toolsUsed = new Set<string>();
  key = `test-key-${randomUUID()}`;
  secret = `test-secret-${randomUUID()}`;
  access = "";
  refresh = "";
  /** What Garmin says about GPS, and what it sends as the file. */
  gps: "said" | "silent" = "said";
  file: "fit" | "gpx" | "tcx" | "refused" | "down" = "fit";
  /** Tokens go stale at once, to force a renewal every run. */
  shortLived = false;
  private challenge = "";
  private server = createServer((req, res) => void this.handle(req, res));

  constructor(readonly kind: "whoop" | "garmin" | "coros") {}
  async start() {
    await new Promise<void>((done) => this.server.listen(0, "127.0.0.1", done));
    return this;
  }
  get url() {
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }
  stop = () => {
    this.server.close();
    this.server.closeAllConnections();
  };

  private async handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url!, this.url);
    this.requests.push({ path: url.pathname, at: Date.now() });
    let body = "";
    for await (const chunk of req) body += String(chunk);
    const send = (status: number, data?: unknown, headers: Record<string, string> = {}) => {
      const raw = typeof data === "string" || data instanceof Uint8Array;
      res.writeHead(status, { ...(raw ? {} : { "content-type": "application/json" }), ...headers }).end(data === undefined ? undefined : raw ? data : JSON.stringify(data));
    };
    if (this.mood === "down" || this.requests.length > this.dieAfter) return send(503);
    if (this.mood === "limit") return send(429, undefined, { "retry-after": "1800" });
    if (this.mood === "key" && !url.pathname.includes("auth")) return send(401);
    this[this.kind](req, url, body, send);
  }
  private newTokens() {
    this.access = randomUUID();
    this.refresh = randomUUID();
    return { access_token: this.access, refresh_token: this.refresh, expires_in: this.shortLived ? 1 : 3600, token_type: "bearer" };
  }
  private bearer = (req: IncomingMessage) => req.headers.authorization === `Bearer ${this.access}`;

  private whoop(req: IncomingMessage, url: URL, body: string, send: Send) {
    const q = url.searchParams;
    if (url.pathname === "/oauth/oauth2/auth") {
      if (q.get("state")?.length !== 8 || !q.get("scope")?.includes("offline")) return send(400);
      return send(302, "", { location: `${q.get("redirect_uri")!.replace("localhost", "127.0.0.1")}?code=abc&state=${q.get("state")}` });
    }
    if (url.pathname === "/oauth/oauth2/token") {
      const f = new URLSearchParams(body);
      if (f.get("client_id") !== this.key || f.get("client_secret") !== this.secret) return send(401);
      const good = f.get("grant_type") === "authorization_code" ? f.get("code") === "abc" : f.get("refresh_token") === this.refresh && f.get("scope") === "offline";
      return good ? send(200, this.newTokens()) : send(400);
    }
    if (!this.bearer(req)) return send(401);
    if (Number(q.get("limit")) > 25) return send(400);
    const [from, to] = [Date.parse(q.get("start")!), Date.parse(q.get("end")!)];
    const within = (t: number) => t >= from && t < to;
    const days = dateRange(FIRST, TODAY).filter((d) => !truth(d).noWatch);
    const zone = { timezone_offset: "-05:00" };
    const iso = (ms: number) => new Date(ms).toISOString();
    const id = (d: string) => Date.parse(d) / DAY;
    const score_state = (d: string) => (d === TODAY ? "PENDING_SCORE" : "SCORED");
    const rows: Record<string, () => unknown[]> = {
      "/developer/v2/cycle": () => days.filter((d) => within(epoch(d, -1))).map((d) => ({ id: id(d), start: iso(epoch(d, -1)), end: null, score_state: "SCORED", step_count: truth(d).steps })),
      "/developer/v2/recovery": () => days.filter((d) => within(epoch(d, 7))).map((d) => ({ cycle_id: id(d), sleep_id: d, score_state: score_state(d), score: d === TODAY ? undefined : { resting_heart_rate: truth(d).rhr, hrv_rmssd_milli: truth(d).hrv + 0.25, spo2_percentage: 96, user_calibrating: false } })),
      "/developer/v2/activity/sleep": () =>
        days.filter((d) => within(epoch(d, -1))).flatMap((d) => {
          const t = truth(d);
          const night = { id: d, cycle_id: id(d), ...zone, start: iso(epoch(d, -1)), end: iso(epoch(d, 6.5)), nap: false, score_state: "SCORED", score: { respiratory_rate: 14.5, stage_summary: { total_awake_time_milli: t.awake * 60000, total_light_sleep_time_milli: t.light * 60000, total_slow_wave_sleep_time_milli: t.deep * 60000, total_rem_sleep_time_milli: t.rem * 60000 } } };
          return [night, { ...night, id: `${d}-nap`, nap: true, start: iso(epoch(d, 13)), end: iso(epoch(d, 14)) }];
        }),
      "/developer/v2/activity/workout": () => days.filter((d) => truth(d).workout && within(epoch(d, 17))).map((d) => ({ id: `w-${d}`, ...zone, start: iso(epoch(d, 17)), end: iso(epoch(d, 17.75)), sport_name: "running", score_state: "SCORED", score: { average_heart_rate: 145, max_heart_rate: 171, distance_meter: 8000 } })),
    };
    const list = rows[url.pathname]?.();
    if (!list) return send(404);
    const at = Number(q.get("nextToken") ?? 0);
    return send(200, { records: list.slice(at, at + 25), next_token: at + 25 < list.length ? String(at + 25) : undefined });
  }

  private garmin(req: IncomingMessage, url: URL, _body: string, send: Send) {
    const q = url.searchParams;
    if (url.pathname === "/personalapitoken-service/personal-api/personal-api-key/token") {
      if (req.method !== "POST" || req.headers.authorization !== `ApiKey ${this.key}`) return send(401);
      const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 86400, n: randomUUID() })).toString("base64url");
      return send(200, (this.access = `h.${payload}.s`));
    }
    if (!this.bearer(req)) return send(401);
    const span = (from: string, to: string, most: number) => {
      const list = dateRange(from, to);
      return list.length > most ? null : list.filter((d) => d >= FIRST && d <= TODAY && !truth(d).noWatch);
    };
    const [from, to] = [q.get("startDate") ?? "", q.get("endDate") ?? ""];
    if (url.pathname === "/usersummary-service/v2/dailysummaries") {
      return send(200, { data: dateRange(from, to).map((d) => ({ calendarDate: d, movement: { steps: { value: truth(d).noWatch ? 0 : truth(d).steps } }, heartRate: { restingValue: truth(d).noWatch ? null : truth(d).rhr }, respiration: { avgValue: 14 }, pulseOx: {} })) });
    }
    const hrv = /^\/hrv-service\/hrv\/daily\/([\d-]+)\/([\d-]+)$/.exec(url.pathname);
    if (hrv) {
      const days = span(hrv[1]!, hrv[2]!, 31);
      return !days ? send(400) : days.length ? send(200, { hrvSummaries: days.map((d) => ({ calendarDate: d, lastNightAvg: truth(d).hrv })) }) : send(204);
    }
    if (url.pathname === "/sleep-service/sleep/dailySleepSummariesByDate") {
      const days = span(from, to, 31);
      if (!days) return send(400);
      return send(200, days.map((d) => {
        const t = truth(d);
        return { calendarDate: d, sleepTimeSeconds: (t.deep + t.rem + t.light) * 60, deepSleepSeconds: t.deep * 60, remSleepSeconds: t.rem * 60, lightSleepSeconds: t.light * 60, awakeSleepSeconds: t.awake * 60, sleepStartTimestampGMT: epoch(d, -1), sleepEndTimestampGMT: epoch(d, 6.5), sleepStartTimestampLocal: epoch(d, -1) + OFFSET * 60000, sleepEndTimestampLocal: epoch(d, 6.5) + OFFSET * 60000 };
      }));
    }
    if (url.pathname === "/activitylist-service/activities/search/activities") {
      const plain = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace("T", " ");
      const list = dateRange(from, to).filter((d) => d >= FIRST && d <= TODAY && truth(d).workout).map((d) => ({ activityId: Date.parse(d) / DAY, activityName: "Morning Run", activityType: { typeKey: "running" }, startTimeLocal: plain(epoch(d, 7) + OFFSET * 60000), startTimeGMT: plain(epoch(d, 7)), distance: 8000, duration: 2500, averageHR: 145, maxHR: 171, elevationGain: 40, ...(this.gps === "said" && { hasPolyline: true }) }));
      const at = Number(q.get("start"));
      return send(200, list.slice(at, at + Number(q.get("limit"))));
    }
    const file = /^\/download-service\/files\/activity\/(\d+)$/.exec(url.pathname);
    if (file && this.file === "refused") return send(403);
    if (file && this.file === "down") return send(500);
    if (file && (this.file === "gpx" || this.file === "tcx")) {
      const spots = Array.from({ length: 60 }, (_, i) => ({ lat: 40.77 + i * 0.0001, time: new Date(Number(file[1]) * DAY + i * 5000).toISOString() }));
      const xml = this.file === "gpx"
        ? `<?xml version="1.0"?><gpx><trk><trkseg>${spots.map((p) => `<trkpt lat="${p.lat}" lon="-73.97"><ele>20</ele><time>${p.time}</time></trkpt>`).join("")}</trkseg></trk></gpx>`
        : `<?xml version="1.0"?><TrainingCenterDatabase><Track>${spots.map((p) => `<Trackpoint><Time>${p.time}</Time><Position><LatitudeDegrees>${p.lat}</LatitudeDegrees><LongitudeDegrees>-73.97</LongitudeDegrees></Position><AltitudeMeters>20</AltitudeMeters></Trackpoint>`).join("")}</Track></TrainingCenterDatabase>`;
      return send(200, zipSync({ [`${file[1]}.${this.file}`]: new TextEncoder().encode(xml) }));
    }
    if (file) return send(200, zipSync({ [`${file[1]}_ACTIVITY.fit`]: fitFile(Number(file[1]) * DAY) }));
    return send(404);
  }

  private coros(req: IncomingMessage, url: URL, body: string, send: Send) {
    const q = url.searchParams;
    switch (url.pathname) {
      case "/mcp": // the front door sends each account to its own region
        return send(307, "", { location: `${this.url}/region/mcp` });
      case "/.well-known/oauth-protected-resource/mcp":
        return send(200, { resource: `${this.url}/region/mcp`, authorization_servers: [this.url] });
      case "/.well-known/oauth-authorization-server":
        return send(200, { authorization_endpoint: `${this.url}/oauth2/authorize`, token_endpoint: `${this.url}/oauth2/token`, registration_endpoint: `${this.url}/connect/register` });
      case "/connect/register": {
        const r = JSON.parse(body) as { redirect_uris: string[]; token_endpoint_auth_method: string };
        return r.token_endpoint_auth_method === "none" && r.redirect_uris[0] === "http://127.0.0.1:43123/callback" ? send(201, { client_id: this.key }) : send(400);
      }
      case "/oauth2/authorize":
        if (q.get("client_id") !== this.key || q.get("code_challenge_method") !== "S256") return send(400);
        this.challenge = q.get("code_challenge")!;
        return send(302, "", { location: `${q.get("redirect_uri")}?code=abc&state=${q.get("state")}` });
      case "/oauth2/token": {
        const f = new URLSearchParams(body);
        const good = f.get("grant_type") === "authorization_code" ? createHash("sha256").update(f.get("code_verifier")!).digest("base64url") === this.challenge : f.get("refresh_token") === this.refresh;
        return good ? send(200, this.newTokens()) : send(400);
      }
      case "/file.fit":
        // The link is its own permission. A sign-in sent here would be a leak.
        return req.headers.authorization ? send(400) : send(200, fitFile(epoch(TODAY, 7)));
      case "/region/mcp":
        break;
      default:
        return send(404);
    }
    if (!this.bearer(req)) return send(401);
    const { id, params } = JSON.parse(body) as { id: number; params: { name: string; arguments: Record<string, string> } };
    this.toolsUsed.add(params.name);
    const a = params.arguments;
    const wide = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`;
    const days = a.startDate ? dateRange(wide(a.startDate), wide(a.endDate!)).filter((d) => d >= FIRST && d <= TODAY && !truth(d).noWatch) : [];
    const answers: Record<string, () => string> = {
      querySleepHrv: () => days.map((d) => `### ${d}\n- Average HRV: ${truth(d).hrv} ms\n- Normal range: 41-77 ms\n- Evaluation: Balanced`).join("\n\n") || "No data.",
      queryDailyHealthData: () => days.map((d) => `${d}\nAverage Heart Rate: 66 bpm\nMin Heart Rate: 44 bpm\nResting Heart Rate: ${truth(d).rhr} bpm\nSteps: ${truth(d).steps.toLocaleString("en-US")}`).join("\n\n") || "No data.",
      querySleepOverview: () => days.map((d) => `${d}\nSleep Score: 88\nDeep Sleep Ratio: 20%\nMain Sleep (asleep): ${Math.floor((truth(d).deep + truth(d).rem + truth(d).light) / 60)}h ${(truth(d).deep + truth(d).rem + truth(d).light) % 60}min\nSleep window: 23:00 - 06:30`).join("\n\n") || "No data.",
      querySleepStages: () => {
        const stages = days.flatMap((d) => {
          const t = truth(d);
          let at = Date.parse(`${d}T00:00:00Z`) - 3_600_000;
          return (["light", "deep", "rem", "awake"] as const).filter((k) => t[k]).map((k) => {
            const from = at;
            at += t[k] * 60_000;
            return { stage: k, startTime: new Date(from).toISOString().slice(0, 19).replace("T", " "), endTime: new Date(at).toISOString().slice(0, 19).replace("T", " ") };
          });
        });
        return JSON.stringify({ stages });
      },
      querySportRecords: () => JSON.stringify({ records: days.filter((d) => truth(d).workout).map((d) => ({ labelId: `4${Date.parse(d) / DAY}`, sportType: 100, name: "Outdoor Run", startTimestamp: epoch(d, 7) / 1000, endTimestamp: epoch(d, 7) / 1000 + 2500 })) }),
      queryActivitySummary: () => "Outdoor Run\nDistance: 8.00 km\nWorkout Time: 41min 40s\nAverage Heart Rate: 145 bpm\nMax Heart Rate: 171 bpm\nCalories: 520 kcal",
      queryActivityFitFileDownloadUrls: () => `run.fit: ${this.url}/file.fit`,
    };
    const answer = answers[params.name];
    if (!answer) return send(200, { jsonrpc: "2.0", id, error: { code: -32601, message: "no such tool" } });
    const message = JSON.stringify({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: answer() }] } });
    return send(200, `event: message\ndata: ${message}\n\n`, { "content-type": "text/event-stream" });
  }
}
type Send = (status: number, data?: unknown, headers?: Record<string, string>) => void;
