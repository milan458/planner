import type { Dataset } from "@/lib/data/dataset";
import type { Day } from "@/lib/data/types";
import { addDays, dateRange, shortDate } from "@/lib/date";
import { hm, plural } from "@/lib/format";

export const ranges = {
  "1m": { name: "1 month", days: 30, before: "the month before" },
  "3m": { name: "3 months", days: 91, before: "the 3 months before" },
  "12m": { name: "12 months", days: 364, before: null },
} as const;
export type RangeKey = keyof typeof ranges;
export const isRange = (v: unknown): v is RangeKey => typeof v === "string" && Object.hasOwn(ranges, v);

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const known = (v: (number | null)[]) => v.filter((x): x is number => x != null);
/** An average needs this many readings, or it says more about the gaps than about you. */
const averageOf = (v: (number | null)[], least: number) => {
  const k = known(v);
  return k.length >= least ? mean(k) : null;
};

export type Trend = {
  key: string; label: string; value: string | null; unit: string; note: string | null;
  /** The bold line, and behind it the single days when the bold line is an average. */
  line: (number | null)[]; days: (number | null)[] | null;
  tips: { x: number; text: string }[]; digits: number; axisUnit: string; about: string;
};

type Measure = {
  key: string; label: string; unit: string; pick: (date: string, day: Day | undefined) => number | null;
  show: (v: number) => string; shift: (v: number) => string; axis?: { scale: number; digits: number; unit: string }; partialToday?: boolean;
};

export function trendsView(data: Dataset, today: string, range: RangeKey) {
  const { days: length, before } = ranges[range];
  const from = addDays(today, 1 - length);
  const dates = dateRange(from, today);
  const round = (v: number) => String(Math.round(v));

  // Some brands send no resting heart rate, only what can be worked out from the night.
  const lowOnly = ![...data.days.values()].some((d) => d.restingHr != null) && [...data.days.values()].some((d) => d.overnightLow != null);
  const measures: Measure[] = [
    { key: "hrv", label: "HRV", unit: "ms", pick: (_, d) => d?.hrv ?? null, show: round, shift: (v) => `${round(v)} ms` },
    { key: "resting", label: lowOnly ? "Overnight low" : "Resting HR", unit: "bpm", pick: (_, d) => (lowOnly ? d?.overnightLow : d?.restingHr) ?? null, show: round, shift: (v) => `${round(v)} bpm` },
    { key: "sleep", label: "Sleep", unit: "a night", pick: (_, d) => d?.sleep?.asleep ?? null, show: hm, shift: hm, axis: { scale: 1 / 60, digits: 1, unit: "h" } },
    { key: "readiness", label: "Readiness", unit: "out of 100", pick: (date) => data.derived.get(date)?.readiness ?? null, show: round, shift: (v) => plural(Math.round(v), "point") },
    {
      key: "steps", label: "Steps", unit: "a day", pick: (_, d) => d?.steps ?? null, partialToday: true,
      show: (v) => Math.round(v).toLocaleString("en-US"), shift: (v) => Math.round(v).toLocaleString("en-US"), axis: { scale: 1 / 1000, digits: 1, unit: "k" },
    },
  ];

  const trends = measures.map((m): Trend => {
    // Today's steps are still being counted, so today would drag every average down.
    const at = (date: string) => (m.partialToday && date === today ? null : m.pick(date, data.days.get(date)));
    const own = dates.map(at);
    const average = averageOf(own, 7);
    const scale = m.axis?.scale ?? 1;
    const say = (v: number | null) => (v == null ? "no reading" : `${m.show(v)}${m.axis ? "" : ` ${m.unit}`}`);

    let note: string | null = null;
    if (before && average != null) {
      const past = averageOf(dateRange(addDays(from, -length), addDays(from, -1)).map(at), Math.ceil(length * 0.4));
      if (past != null && known(own).length >= length * 0.4) {
        const diff = average - past;
        // Compared as it is printed, so "0 above" never appears.
        note = m.shift(Math.abs(diff)) === m.shift(0) ? `Same as ${before}` : `${m.shift(Math.abs(diff))} ${diff > 0 ? "above" : "below"} ${before}`;
      }
    } else if (!before && average != null) {
      const lately = averageOf(own.slice(-28), 7);
      if (lately != null) note = `Last 4 weeks: ${m.show(lately)}`;
    }

    let line = own;
    let days: Trend["days"] = null;
    const sayDay = (i: number) => (m.partialToday && dates[i] === today ? "still counting" : say(own[i]!));
    let tips = dates.map((d, i) => `${shortDate(d)} · ${sayDay(i)}`);
    if (range === "3m") {
      line = dates.map((d) => averageOf(dateRange(addDays(d, -6), d).map(at), 3));
      days = own;
      tips = dates.map((d, i) => `${shortDate(d)} · ${sayDay(i)}${line[i] == null ? "" : `, 7-day average ${m.show(line[i]!)}`}`);
    } else if (range === "12m") {
      const weeks = Array.from({ length: length / 7 }, (_, i) => i * 7);
      line = weeks.map((i) => averageOf(own.slice(i, i + 7), 3));
      tips = weeks.map((i, w) => `Week of ${shortDate(dates[i]!)} · ${say(line[w]!)}`);
    }
    return {
      key: m.key, label: m.label, unit: m.unit, value: average == null ? null : m.show(average), note,
      line: line.map((v) => v && v * scale), days: days && days.map((v) => v && v * scale),
      tips: tips.map((text, i) => ({ x: i / (tips.length - 1), text })), digits: m.axis?.digits ?? 0, axisUnit: m.axis?.unit ?? "",
      about: average == null ? `${m.label}: too few readings.` : `${m.label} over ${ranges[range].name}. Average ${m.show(average)} ${m.unit}.${note ? ` ${note}.` : ""}`,
    };
  });

  // Training is added up, not averaged.
  const step = range === "1m" ? 1 : 7;
  const minutes = (a: string, b: string) => data.workouts.filter((w) => w.date >= a && w.date <= b).reduce((sum, w) => sum + w.durationS / 60, 0);
  const inRange = data.workouts.filter((w) => w.date >= from);
  const total = minutes(from, today);
  const first = data.workouts[0]?.date;
  let trainingNote: string | null = null;
  if (before && first && first <= addDays(from, -length)) {
    const diff = Math.round(total - minutes(addDays(from, -length), addDays(from, -1)));
    trainingNote = diff === 0 ? `Same as ${before}` : `${hm(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than ${before}`;
  }
  const bars = Array.from({ length: length / step }, (_, i) => {
    const start = dates[i * step]!;
    const sum = minutes(start, addDays(start, step - 1));
    return { value: sum || null, tip: `${step === 7 ? "Week of " : ""}${shortDate(start)} · ${sum ? hm(sum) : "no workouts"}` };
  });

  const lead = trends.find((t) => t.note && t.key !== "readiness") ?? null;
  const any = trends.some((t) => t.value != null) || inRange.length > 0;
  return {
    headline: {
      verdict: any ? `The last ${ranges[range].name.replace(/^1 /, "")}.` : "No history yet.",
      fact: !any ? "It fills in after the first sync." : !lead ? "Averages, and how they moved." : before ? `${lead.label}: ${lead.note!.replace(/^Same/, "same")}.` : `${lead.label} averaged ${lead.value} ${lead.unit}.`,
    },
    trends,
    training: { value: inRange.length ? hm(total) : null, count: plural(inRange.length, "workout"), note: trainingNote, bars, any: inRange.length > 0 },
    xLabels: [{ x: 0, text: shortDate(from) }, { x: 0.5, text: shortDate(dates[Math.floor(length / 2)]!) }, { x: 1, text: "Today" }],
  };
}
