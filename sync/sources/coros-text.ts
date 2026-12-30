// COROS answers mostly in plain text and says not to rely on its form. These
// helpers look for a date, then for "name: value" lines under it, and return
// nothing rather than guess when a line is not clear.

export type DayText = { date: string; lines: { name: string; value: string }[] };

const DATE = /\b(20\d\d)[-/.]?(0[1-9]|1[0-2])[-/.]?(0[1-9]|[12]\d|3[01])\b/;
const dateIn = (text: string) => {
  const m = DATE.exec(text);
  return m && `${m[1]}-${m[2]}-${m[3]}`;
};

/** The answer cut into days. `only` is the day asked about, for answers that do not repeat it. */
export function byDay(text: string, only?: string): DayText[] {
  const days: DayText[] = [];
  const day = (date: string) => days.find((d) => d.date === date) ?? (days.push({ date, lines: [] }), days.at(-1)!);
  const json = parseJson(text);
  if (json !== undefined) {
    const walk = (node: unknown, date: string | undefined, path: string) => {
      if (Array.isArray(node)) return node.forEach((n) => walk(n, date, path));
      if (!node || typeof node !== "object") return void (date && path && node != null && day(date).lines.push({ name: path, value: String(node) }));
      const entries = Object.entries(node);
      const own = entries.find(([k, v]) => /date|day/i.test(k) && dateIn(String(v)));
      const here = own ? dateIn(String(own[1]))! : date;
      for (const [k, v] of entries) if (k !== own?.[0]) walk(v, here, `${path} ${k.replace(/([a-z])([A-Z])/g, "$1 $2")}`.trim());
    };
    walk(json, only, "");
    return days;
  }
  let current = only;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/[*#|`]/g, " ").trim();
    const date = dateIn(line);
    const isHeading = date && !/\d{1,2}:\d{2}/.test(line);
    if (isHeading) current = date;
    if (!current) continue;
    const rest = isHeading ? line.replace(DATE, " ") : line;
    for (const part of rest.split(/,(?!\d)|;|\s{2,}/)) {
      const m = /^[-•\s:]*([A-Za-z][^:]*?)\s*[:=]\s*(.+)$/.exec(part);
      if (m) day(current).lines.push({ name: m[1]!, value: m[2]!.trim() });
    }
  }
  return days;
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** The first number on a line whose name matches, skipping lines about ranges and baselines. */
export function pick(day: DayText, name: RegExp, not = /range|normal|baseline|min|max|low|high|goal|target/i): number | null {
  for (const l of day.lines) {
    if (!name.test(l.name) || not.test(l.name)) continue;
    const m = /-?\d[\d,]*(?:\.\d+)?/.exec(l.value);
    const n = m ? Number(m[0].replace(/,/g, "")) : NaN;
    if (n > 0) return n;
  }
  return null;
}

/** "7h 57min", "7:57", "477 min" or "28620 s", in minutes. */
export function duration(text: string): number | null {
  const hm = /(\d+)\s*h(?:ours?|rs?)?\s*(?:(\d+)\s*m)?/i.exec(text);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2] ?? 0);
  const clock = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(text.trim());
  if (clock) return clock[3] ? Number(clock[1]) * 60 + Number(clock[2]) + Number(clock[3]) / 60 : Number(clock[1]) * 60 + Number(clock[2]);
  const min = /(\d+(?:\.\d+)?)\s*m(?:in)?(?:s|utes)?(?:\s*(\d+)\s*s)?/i.exec(text);
  if (min) return Number(min[1]) + Number(min[2] ?? 0) / 60;
  const sec = /(\d+)\s*s/i.exec(text);
  return sec ? Number(sec[1]) / 60 : null;
}

export type Stretch = { stage: "deep" | "rem" | "light" | "awake"; from: number; to: number };

const stageOf = (text: string) => (/\bdeep\b/i.test(text) ? "deep" : /\brem\b/i.test(text) ? "rem" : /\blight\b/i.test(text) ? "light" : /\b(awake|wake)\b/i.test(text) ? "awake" : null);

/** Stage intervals, from JSON objects or from lines such as "2026-12-30 01:10 - 02:05 deep". */
export function stretches(text: string, only?: string): Stretch[] {
  const out: Stretch[] = [];
  const json = parseJson(text);
  // Local wall time is kept as if it were UTC; only differences and the clock matter here.
  const wall = (v: unknown) => {
    if (typeof v === "number") return v > 1e12 ? v : v * 1000;
    const m = /(20\d\d)-?(\d\d)-?(\d\d)[T ](\d\d):(\d\d)(?::(\d\d))?/.exec(String(v));
    return m ? Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!, +(m[6] ?? 0)) : NaN;
  };
  if (json !== undefined) {
    const walk = (node: unknown) => {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!node || typeof node !== "object") return;
      const o = node as Record<string, unknown>;
      const key = (re: RegExp) => Object.keys(o).find((k) => re.test(k));
      const [s, e, k] = [key(/^start/i), key(/^end/i), key(/stage|type|level|state/i)];
      const stage = k && stageOf(String(o[k]));
      if (s && e && stage) {
        const [from, to] = [wall(o[s]), wall(o[e])];
        if (to > from) out.push({ stage, from, to });
      } else Object.values(o).forEach(walk);
    };
    walk(json);
    return out;
  }
  let date = only;
  for (const line of text.split(/\r?\n/)) {
    date = dateIn(line) ?? date;
    const stage = stageOf(line);
    const times = [...line.matchAll(/(?:(20\d\d-\d\d-\d\d)[T ])?\b(\d{1,2}):(\d{2})(?::\d{2})?\b/g)];
    if (!stage || !date || times.length < 2) continue;
    const [a, b] = times.map((t) => ({ at: Date.UTC(+(t[1] ?? date!).slice(0, 4), +(t[1] ?? date!).slice(5, 7) - 1, +(t[1] ?? date!).slice(8, 10), +t[2]!, +t[3]!), dated: Boolean(t[1]) }));
    // Under a wake-up date, evening times belong to the day before.
    const shift = (p: { at: number; dated: boolean }) => (!p.dated && new Date(p.at).getUTCHours() >= 18 ? p.at - 86_400_000 : p.at);
    const [from, to] = [shift(a!), shift(b!)];
    if (to > from && to - from < 12 * 3_600_000) out.push({ stage, from, to });
  }
  return out;
}
