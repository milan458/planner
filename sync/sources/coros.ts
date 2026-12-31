import { createHash, randomBytes } from "node:crypto";
import { addDays, dateRange, toLocalIso } from "@/lib/date";
import { longestPerDate, reading, tidyName, workoutType } from "../convert";
import { fileTrack } from "../fit";
import { AuthError, baseUrl, LaterError, refused, request } from "../http";
import { PORT, signIn } from "../oauth";
import { readSecret, writeSecret } from "../secrets";
import type { Batch, DailyIn, Reader, SleepIn, WorkoutIn } from "../types";
import { byDay, duration, parseJson, pick, stretches } from "./coros-text";

// COROS's official MCP server: https://github.com/coroslab/coros-mcp
const base = () => baseUrl("COROS", "https://mcp.coros.com");
const REDIRECT = `http://127.0.0.1:${PORT}/callback`;
const SCOPES = "openid offline_access mcp.tools";

// The permission COROS grants also covers changing things. Dayline only ever reads.
const allowed = ["querySleepHrv", "queryDailyHealthData", "querySleepOverview", "querySleepStages", "querySportRecords", "queryActivitySummary", "queryActivityFitFileDownloadUrls"] as const;
type Tool = (typeof allowed)[number];

type Secret = { endpoint: string; tokenUrl: string; clientId: string; access: string; refresh: string; expires: number };

/** COROS moves each account to a server in its own region. Follow only to COROS. */
function trusted(url: string) {
  const u = new URL(url);
  const ok = (u.protocol === "https:" && (u.hostname === "coros.com" || u.hostname.endsWith(".coros.com"))) || u.origin === base();
  if (!ok) throw new Error("COROS pointed to an address outside coros.com, so Dayline stopped.");
  return url;
}

async function discover() {
  let endpoint = `${base()}/mcp`;
  const probe = await request(endpoint, { method: "POST", redirect: "manual", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: "{}" });
  const moved = probe.headers.get("location");
  if (moved) endpoint = trusted(new URL(moved, endpoint).toString());
  const origin = new URL(endpoint).origin;
  const metadata = /resource_metadata="([^"]+)"/.exec(probe.headers.get("www-authenticate") ?? "")?.[1] ?? `${origin}/.well-known/oauth-protected-resource/mcp`;
  const json = async (url: string) => {
    const res = await request(trusted(url));
    return res.ok ? ((await res.json().catch(() => null)) as Record<string, unknown> | null) : null;
  };
  const server = ((await json(metadata))?.authorization_servers as string[] | undefined)?.[0] ?? origin;
  const root = trusted(server).replace(/\/$/, "");
  const config = (await json(`${root}/.well-known/oauth-authorization-server`)) ?? (await json(`${root}/.well-known/openid-configuration`));
  if (!config) throw new LaterError("COROS’s sign-in service did not answer.");
  const [authorize, token, register] = ["authorization_endpoint", "token_endpoint", "registration_endpoint"].map((k) => trusted(String(config[k])));
  return { endpoint, authorize: authorize!, token: token!, register: register! };
}

async function token(url: string, params: Record<string, string>, keep: Pick<Secret, "endpoint" | "clientId">): Promise<Secret> {
  const res = await request(url, { method: "POST", body: new URLSearchParams({ client_id: keep.clientId, ...params }) });
  if (!res.ok) throw new AuthError("COROS did not accept the saved sign-in.");
  const t = (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number };
  const secret = { ...keep, tokenUrl: url, access: t.access_token, refresh: t.refresh_token ?? params.refresh_token ?? "", expires: Date.now() + t.expires_in * 1000 };
  writeSecret("coros", secret);
  return secret;
}

export async function connectCoros() {
  const { endpoint, authorize, token: tokenUrl, register } = await discover();
  const res = await request(register, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: "Dayline", redirect_uris: [REDIRECT], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: SCOPES }),
  });
  if (!res.ok) throw refused(res, "COROS");
  const { client_id: clientId } = (await res.json()) as { client_id: string };
  const verifier = randomBytes(48).toString("base64url");
  const page = new URL(authorize);
  page.search = new URLSearchParams({
    response_type: "code", client_id: clientId, redirect_uri: REDIRECT, scope: SCOPES, resource: endpoint,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
  }).toString();
  const code = await signIn(page, randomBytes(16).toString("hex"), "COROS");
  await token(tokenUrl, { grant_type: "authorization_code", code, redirect_uri: REDIRECT, code_verifier: verifier, resource: endpoint }, { endpoint, clientId });
}

const compact = (date: string) => date.replaceAll("-", "");

export function coros(): Reader {
  let secret = readSecret<Secret>("coros");
  if (!secret) throw new AuthError("COROS is not signed in on this computer.");
  let calls = 0;

  const refresh = async () => (secret = await token(secret!.tokenUrl, { grant_type: "refresh_token", refresh_token: secret!.refresh }, secret!));

  async function call(name: Tool, args: Record<string, unknown>): Promise<string> {
    if (!allowed.includes(name)) throw new Error("Dayline only reads from COROS.");
    if (secret!.expires < Date.now() + 60_000) await refresh();
    const post = () =>
      request(secret!.endpoint, {
        method: "POST", redirect: "manual", gapMs: 1000,
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18", authorization: `Bearer ${secret!.access}` },
        body: JSON.stringify({ jsonrpc: "2.0", id: ++calls, method: "tools/call", params: { name, arguments: args } }),
      });
    let res = await post();
    if (res.status === 401) {
      await refresh();
      res = await post();
    }
    if (res.status === 307 || res.status === 308) {
      secret = { ...secret!, endpoint: trusted(new URL(res.headers.get("location") ?? "", secret!.endpoint).toString()) };
      writeSecret("coros", secret);
      res = await post();
    }
    if (!res.ok) throw refused(res, "COROS");
    const body = await res.text();
    // Either plain JSON or a stream of events; the answer is the one carrying our number.
    const messages = body.trimStart().startsWith("{") ? [parseJson(body)] : body.split(/\r?\n\r?\n/).map((e) => parseJson(e.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n")));
    const answer = messages.find((m): m is { result?: { isError?: boolean; content?: { type: string; text?: string }[] }; error?: unknown } => typeof m === "object" && m !== null && ("result" in m || "error" in m));
    const text = (answer?.result?.content ?? []).flatMap((c) => (c.type === "text" && c.text ? [c.text] : [])).join("\n");
    if (!answer?.result || answer.result.isError) {
      if (/limit|quota|too many|frequen/i.test(text)) throw new LaterError("COROS asked us to slow down.", Date.now() + 3_600_000);
      throw new Error("COROS could not answer one of the questions.");
    }
    return text;
  }

  /** The list has no pages, so a full answer means asking again about less. */
  async function records(from: string, to: string): Promise<Record<string, unknown>[]> {
    const LIMIT = 100;
    const text = await call("querySportRecords", { startDate: compact(from), endDate: compact(to), limit: LIMIT });
    const found = findRecords(text);
    if (found.length < LIMIT || from === to) return found;
    const days = dateRange(from, to);
    const middle = days[Math.floor(days.length / 2) - 1]!;
    return [...(await records(from, middle)), ...(await records(addDays(middle, 1), to))];
  }

  return {
    id: "coros",
    chunkDays: 7,
    async read(from, to): Promise<Batch> {
      const range = { startDate: compact(from), endDate: compact(to) };
      const only = from === to ? from : undefined;
      const [hrv, health, overview] = [await call("querySleepHrv", range), await call("queryDailyHealthData", { ...range, metrics: "all" }), await call("querySleepOverview", range)];
      const stages = stretches(await call("querySleepStages", range), only);

      const daily: DailyIn[] = [
        ...byDay(hrv, only).map((d) => ({ date: d.date, hrv: pick(d, /hrv/i) })),
        ...byDay(health, only).map((d) => ({ date: d.date, restingHr: pick(d, /rest/i, /range|baseline/i), steps: pick(d, /step/i) })),
      ].filter((d) => d.date >= from && d.date <= to);
      const sleep = nights(stages, overview, only).filter((n) => n.date >= from && n.date <= to);

      const workouts: WorkoutIn[] = [];
      for (const r of await records(from, to)) {
        const w = await readWorkout(r);
        if (w) workouts.push(w);
      }
      const unread = [
        [hrv, /hrv/i, daily.some((d) => d.hrv)], [health, /rest/i, daily.some((d) => d.restingHr)], [overview, /asleep|score/i, sleep.length > 0],
      ].filter(([text, about, ok]) => !ok && (about as RegExp).test(text as string) && /\d/.test(text as string)).length;
      return { daily, sleep, workouts, warning: unread ? "COROS sent some answers in a form Dayline cannot read yet. Those values are left blank." : undefined };
    },
    // COROS allows 50 files a day; a few are left for the user.
    route: {
      perRun: 5,
      perDay: 40,
      async read(id) {
        const [labelId, sportType] = id.split("~");
        const text = await call("queryActivityFitFileDownloadUrls", { labelId, sportType: Number(sportType) });
        const url = /https?:\/\/[^\s"'<>)\]]+/.exec(text)?.[0];
        if (!url) throw new Error("COROS gave no file");
        const u = new URL(url);
        if (u.protocol !== "https:" && u.origin !== base()) return [];
        // The link carries its own permission, so the sign-in is not sent along.
        const res = await request(url);
        if (!res.ok) throw new Error(`COROS refused the file (${res.status})`);
        return fileTrack(new Uint8Array(await res.arrayBuffer()));
      },
    },
  };

  async function readWorkout(r: Record<string, unknown>): Promise<WorkoutIn | null> {
    const seconds = (v: unknown) => (Number(v) > 1e12 ? Number(v) / 1000 : Number(v));
    const [start, end] = [seconds(r.startTimestamp), seconds(r.endTimestamp)];
    if (!r.labelId || !(end > start)) return null;
    const text = await call("queryActivitySummary", { labelId: String(r.labelId), sportType: Number(r.sportType) });
    const day = byDay(text, "2000-01-01").reduce((a, b) => ({ date: a.date, lines: [...a.lines, ...b.lines] }), { date: "", lines: [] as { name: string; value: string }[] });
    const line = (name: RegExp, not = /lap|split/i) => day.lines.find((l) => name.test(l.name) && !not.test(l.name))?.value;
    const length = line(/distance/i);
    const n = Number(/[\d.]+/.exec(length ?? "")?.[0]);
    const name = String(r.name ?? r.sportName ?? line(/^(name|title|activity|sport|sport type)$/i) ?? "Workout");
    const active = duration(line(/moving time|workout time|duration|total time|^time$/i) ?? "");
    return {
      id: `${String(r.labelId)}~${Number(r.sportType)}`, start: toLocalIso(start * 1000), type: workoutType(`${name} ${line(/sport|type/i) ?? ""}`), name: tidyName(name),
      durationS: active ? active * 60 : end - start,
      distanceM: n > 0 ? n * (/\bmi/i.test(length!) ? 1609.344 : /km/i.test(length!) ? 1000 : 1) : null,
      ascentM: reading(/[\d.]+/.exec(line(/ascent|elevation gain|climb/i) ?? "")?.[0]), avgHr: pick(day, /(avg|average|mean).*(heart|hr)|(heart|hr).*(avg|average|mean)/i, /zone/i), maxHr: pick(day, /max.*(heart|hr)|(heart|hr).*max/i, /zone/i),
      route: true,
    };
  }
}

export function findRecords(text: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === "object") {
      if ("labelId" in node) out.push(node as Record<string, unknown>);
      else Object.values(node).forEach(walk);
    }
  };
  const json = parseJson(text);
  if (json !== undefined) walk(json);
  else
    // One record per "labelId", with its fields somewhere after it.
    for (const part of text.split(/(?=\blabelId\b)/).slice(1)) {
      const field = (name: string) => new RegExp(`${name}\\W+([\\w.-]+)`).exec(part)?.[1];
      out.push({ labelId: field("labelId"), sportType: field("sportType"), startTimestamp: field("startTimestamp"), endTimestamp: field("endTimestamp"), name: /(?:name|sportName)\W+([^\n,|]+)/i.exec(part)?.[1]?.trim() });
    }
  return out;
}

/** Nights from the stage list; without one, the total from the overview, with the stages left blank. */
function nights(stages: ReturnType<typeof stretches>, overview: string, only?: string): SleepIn[] {
  const groups: (typeof stages)[] = [];
  for (const s of stages.sort((a, b) => a.from - b.from)) {
    const last = groups.at(-1);
    if (last && s.from - last.at(-1)!.to < 90 * 60_000) last.push(s);
    else groups.push([s]);
  }
  const local = (wall: number) => {
    // Wall-clock time, given this computer's offset on that date.
    const text = new Date(wall).toISOString().slice(0, 19);
    return toLocalIso(new Date(text).getTime());
  };
  const staged = groups.map((g): SleepIn => {
    const sum = (k: string) => g.filter((s) => s.stage === k).reduce((n, s) => n + (s.to - s.from) / 60_000, 0);
    const end = local(g.at(-1)!.to);
    return { date: end.slice(0, 10), start: local(g[0]!.from), end, deep: sum("deep"), rem: sum("rem"), light: sum("light"), awake: sum("awake"), asleep: sum("deep") + sum("rem") + sum("light") };
  });
  const found = longestPerDate(staged);
  for (const d of byDay(overview, only)) {
    if (found.some((n) => n.date === d.date)) continue;
    const asleep = duration(d.lines.find((l) => /asleep|sleep (time|duration)|main sleep/i.test(l.name) && !/goal|nap/i.test(l.name))?.value ?? "");
    const window = d.lines.map((l) => /(\d{1,2}):(\d{2})\s*(?:-|–|to|~)\s*(\d{1,2}):(\d{2})/.exec(l.value)).find(Boolean);
    if (!asleep || !window) continue;
    const [h1, m1, h2, m2] = window.slice(1).map(Number) as [number, number, number, number];
    const midnight = Date.parse(`${d.date}T00:00:00Z`);
    const start = midnight + (h1 * 60 + m1) * 60_000 - (h1 * 60 + m1 > h2 * 60 + m2 ? 86_400_000 : 0);
    found.push({ date: d.date, start: local(start), end: local(midnight + (h2 * 60 + m2) * 60_000), deep: null, rem: null, light: null, awake: null, asleep });
  }
  return found;
}
