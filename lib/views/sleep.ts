import type { Dataset } from "@/lib/data/dataset";
import type { Sleep } from "@/lib/data/types";
import { addDays, clock, dateRange, daysBetween, hourOf, longDate, shortDate } from "@/lib/date";
import { hm, plural } from "@/lib/format";

const WINDOW = 14;
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/** Hours from midnight before waking up, so 11 PM is -1 and 1 AM is 1. Works for any sleep pattern. */
const fromMidnight = (date: string, iso: string) => daysBetween(date, iso.slice(0, 10)) * 24 + hourOf(iso);
const spread = (v: number[]) => Math.sqrt(v.reduce((a, b) => a + (b - mean(v)) ** 2, 0) / (v.length - 1));

const stages = [["deep", "Deep"], ["rem", "REM"], ["light", "Light"], ["awake", "Awake"]] as const;

export function sleepView(data: Dataset, today: string, goalMin: number, asked: string | undefined) {
  const nightOf = (date: string): Sleep | null => data.days.get(date)?.sleep ?? null;
  const all = [...data.days].filter(([, d]) => d.sleep).map(([date]) => date).sort();
  const latest = all.at(-1);
  // The night asked for, or the newest one there is.
  const picked = asked ?? latest ?? today;
  const sleep = nightOf(picked);

  // Fixed blocks of 14 nights counted back from today, so picking a night inside one does not move the chart.
  const block = Math.floor(daysBetween(picked, today) / WINDOW);
  const to = addDays(today, -block * WINDOW);
  const dates = dateRange(addDays(to, 1 - WINDOW), to);
  const nights = dates.map((date) => {
    const s = nightOf(date);
    const staged = s && s.deep != null && s.rem != null && s.light != null;
    return {
      date, day: "SMTWTFS"[new Date(`${date}T00:00:00Z`).getUTCDay()]!, number: Number(date.slice(8)), picked: date === picked,
      asleep: s?.asleep ?? null,
      parts: !s ? [] : staged ? [{ key: "deep", min: s.deep! }, { key: "rem", min: s.rem! }, { key: "light", min: s.light! }] : [{ key: "whole", min: s.asleep }],
      label: `${longDate(date)}: ${s ? `${hm(s.asleep)} asleep` : "nothing recorded"}`,
      bed: s && fromMidnight(date, s.start), wake: s && fromMidnight(date, s.end),
      tip: `${shortDate(date)} · ${s ? `${clock(hourOf(s.start))} to ${clock(hourOf(s.end))}` : "nothing recorded"}`,
    };
  });

  const slept = nights.filter((n) => n.bed != null && n.wake != null);
  const beds = slept.map((n) => n.bed!);
  const wakes = slept.map((n) => n.wake!);
  const rhythm = slept.length < 5 ? null : { bed: clock(mean(beds)), wake: clock(mean(wakes)), bedVaries: Math.round(spread(beds) * 60), wakeVaries: Math.round(spread(wakes) * 60) };

  // The week is always the latest one: this is about now, not about the night being looked at.
  const week = dateRange(addDays(today, -6), today).map((date) => ({ date, asleep: nightOf(date)?.asleep ?? null }));
  const recorded = week.map((w) => w.asleep).filter((v): v is number => v != null);
  const short = Math.round(goalMin * recorded.length - recorded.reduce((a, b) => a + b, 0));

  // Usual means the 60 nights before this one, and needs 14 of them.
  const before = dateRange(addDays(picked, -60), addDays(picked, -1)).map(nightOf);
  const usual = stages.map(([key, name]) => {
    const past = before.map((s) => s?.[key]).filter((v): v is number => v != null);
    return { key, name, now: sleep?.[key] ?? null, usual: past.length >= 14 ? mean(past) : null };
  });
  const inBed = sleep && (Date.parse(sleep.end) - Date.parse(sleep.start)) / 60_000;

  const headline =
    !recorded.length
      ? latest ? { verdict: "No sleep this week.", fact: `The newest night is ${longDate(latest)}.` } : { verdict: "No sleep recorded yet.", fact: "It appears after the first sync." }
      : {
          verdict: short <= 0 ? "Well slept." : short / recorded.length < 15 ? "Close to your goal." : short / recorded.length < 45 ? "A little short." : "Short on sleep.",
          fact: `${short === 0 ? "Exactly on" : `${hm(Math.abs(short))} ${short > 0 ? "under" : "over"}`} your goal across ${plural(recorded.length, "night")} this week.`,
        };

  return {
    headline, picked, nights, rhythm, usual,
    span: `${shortDate(dates[0]!)} to ${shortDate(to)}`,
    earlier: all[0] && all[0] < dates[0]! ? addDays(dates[0]!, -1) : null,
    later: block > 0 ? addDays(to, 1) : null,
    previousNight: all.findLast((d) => d < picked) ?? null,
    nextNight: all.find((d) => d > picked) ?? null,
    night: sleep && {
      deep: sleep.deep, rem: sleep.rem, light: sleep.light, awake: sleep.awake, total: hm(sleep.asleep),
      span: `${clock(hourOf(sleep.start))} to ${clock(hourOf(sleep.end))}`,
      inBed: inBed && inBed >= sleep.asleep ? `Asleep for ${Math.round((sleep.asleep / inBed) * 100)}% of ${hm(inBed)} in bed` : null,
    },
    week: {
      recorded: recorded.length, short, average: recorded.length ? hm(mean(recorded)) : null,
      days: week.map((w) => ({ value: w.asleep, label: "SMTWTFS"[new Date(`${w.date}T00:00:00Z`).getUTCDay()]!, tip: `${shortDate(w.date)} · ${w.asleep == null ? "nothing recorded" : `${hm(w.asleep)} asleep`}` })),
    },
  };
}
export type SleepView = ReturnType<typeof sleepView>;
