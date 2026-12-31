import type { Dataset } from "@/lib/data/dataset";
import type { Checkin, Day, PlanSession } from "@/lib/data/types";
import { addDays, dateRange, longDate, shortDate, weekday } from "@/lib/date";
import { distance, hm, plural } from "@/lib/format";
import type { Settings } from "@/lib/settings";

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
/** Too few readings say more about the gaps than about the week. */
const averageOf = (v: (number | null | undefined)[], least: number) => {
  const known = v.filter((x): x is number => x != null);
  return known.length >= least ? mean(known) : null;
};
export const mondayOf = (date: string) => addDays(date, -weekday(date));

/** The week to open with: the last finished one, or from Sunday on, the one ending today. */
export const defaultWeek = (today: string) => (weekday(today) === 6 ? mondayOf(today) : addDays(mondayOf(today), -7));

type Note = { text: string; tone: "good" | "watch" | "plain" };
type Input = {
  data: Dataset; settings: Settings; today: string; monday: string;
  /** Sessions from this Monday to a week past today. */
  plan: PlanSession[];
  checkins: { date: string; checkin: Checkin | null }[];
};

export function reviewView({ data, settings, today, monday, plan, checkins }: Input) {
  const { units, sleepGoalMin } = settings;
  const sunday = addDays(monday, 6);
  const running = sunday > today || sunday === today;
  const dates = dateRange(monday, sunday);
  const lived = dates.filter((d) => d <= today);
  const before = dateRange(addDays(monday, -28), addDays(monday, -1));
  const round = (v: number) => String(Math.round(v));

  const measures: { key: string; label: string; pick: (date: string, day: Day | undefined) => number | null | undefined; show: (v: number) => string; unit: string }[] = [
    { key: "sleep", label: "Sleep a night", pick: (_, d) => d?.sleep?.asleep, show: hm, unit: "" },
    { key: "hrv", label: "HRV", pick: (_, d) => d?.hrv, show: round, unit: " ms" },
    { key: "resting", label: "Resting HR", pick: (_, d) => d?.restingHr, show: round, unit: " bpm" },
    { key: "readiness", label: "Readiness", pick: (date) => data.derived.get(date)?.readiness, show: round, unit: "" },
    // Today's steps are still being counted.
    { key: "steps", label: "Steps a day", pick: (date, d) => (date === today ? null : d?.steps), show: (v) => Math.round(v).toLocaleString("en-US"), unit: "" },
  ];
  const body = measures.map((m) => {
    const at = (date: string) => m.pick(date, data.days.get(date));
    const now = averageOf(lived.map(at), 3);
    const usual = averageOf(before.map(at), 10);
    // Taken from the rounded figures, so it always agrees with the two beside it.
    const diff = now == null || usual == null ? null : Math.round(now) - Math.round(usual);
    const size = diff == null ? null : m.show(Math.abs(diff));
    return {
      key: m.key, label: m.label, raw: now, diff,
      now: now == null ? null : m.show(now) + m.unit, usual: usual == null ? null : m.show(usual),
      change: diff == null || size == null ? null : diff === 0 ? "Same" : `${diff > 0 ? "+" : "−"}${size}`,
    };
  });
  const of = (key: string) => body.find((b) => b.key === key)!;

  // Training: this week against an average week of the four before it.
  const workouts = data.workouts.filter((w) => w.date >= monday && w.date <= sunday);
  const minutes = (list: typeof workouts) => list.reduce((sum, w) => sum + w.durationS / 60, 0);
  const total = minutes(workouts);
  const firstWorkout = data.workouts[0]?.date;
  const usualWeek = firstWorkout && firstWorkout < addDays(monday, -21) ? minutes(data.workouts.filter((w) => w.date >= before[0]! && w.date < monday)) / 4 : null;
  const share = !running && usualWeek ? total / usualWeek : null;
  const run = workouts.filter((w) => w.type === "run").reduce((sum, w) => sum + (w.distanceM ?? 0), 0);

  const sessions = plan.filter((p) => p.date >= monday && p.date <= sunday).map((p) => ({
    id: p.id, title: p.title, day: longDate(p.date).slice(0, 3),
    size: p.distanceM ? `${distance(p.distanceM, units)} ${units}` : p.durationS ? hm(p.durationS / 60) : "",
    state: p.workoutId ? ("done" as const) : p.date < today ? ("missed" as const) : ("planned" as const),
  }));
  const due = sessions.filter((s) => s.state !== "planned");
  const done = due.filter((s) => s.state === "done").length;

  // Check-ins: averages over the days that were logged, and only those.
  const logged = checkins.map((c) => c.checkin).filter((c): c is Checkin => c != null);
  const habits = !logged.length ? null : {
    days: logged.length,
    rows: [
      { label: "Water", value: `${(mean(logged.map((c) => c.waterMl)) / 1000).toFixed(1)} L`, met: logged.filter((c) => c.waterMl >= settings.waterGoalMl).length },
      { label: "Protein", value: `${round(mean(logged.map((c) => c.proteinG)))} g`, met: logged.filter((c) => c.proteinG >= settings.proteinGoalG).length },
      { label: "Supplements", value: `${mean(logged.map((c) => settings.supplements.filter((_, i) => c.supplements[i]).length)).toFixed(1)} of ${settings.supplements.length}`, met: logged.filter((c) => settings.supplements.every((_, i) => c.supplements[i])).length },
      { label: "Caffeine", value: `${round(mean(logged.map((c) => c.cups.reduce((sum, cup) => sum + cup.mg, 0))))} mg`, met: null },
    ],
  };

  const table = dates.map((date) => {
    const ready = data.derived.get(date)?.readiness;
    const sleep = data.days.get(date)?.sleep?.asleep;
    return {
      date, day: longDate(date).slice(0, 3), short: shortDate(date), ahead: date > today,
      readiness: ready == null ? null : round(ready), sleep: sleep == null ? null : hm(sleep),
      training: workouts.filter((w) => w.date === date).map((w) => ({ id: w.id, name: w.name, size: w.distanceM ? `${distance(w.distanceM, units)} ${units}` : hm(w.durationS / 60) })),
    };
  });

  const sleep = of("sleep");
  const short = sleep.raw == null ? null : Math.round(sleepGoalMin - sleep.raw);
  const scored = lived.map((d) => ({ d, r: data.derived.get(d)?.readiness })).filter((x): x is { d: string; r: number } => x.r != null).sort((a, b) => b.r - a.r);

  const notes: Note[] = [];
  if (short != null) notes.push(short <= 0 ? { text: `You averaged ${sleep.now} of sleep and met your goal.`, tone: "good" } : { text: `You averaged ${sleep.now} of sleep, ${hm(short)} under your goal.`, tone: short >= 30 ? "watch" : "plain" });
  if (due.length) notes.push({ text: done === due.length ? `You did all ${plural(due.length, "planned session")}${running ? " so far" : ""}.` : `You did ${done} of ${plural(due.length, "planned session")}${running ? " so far" : ""}.`, tone: done === due.length ? "good" : due.length - done >= 2 ? "watch" : "plain" });
  if (share != null && Math.abs(share - 1) >= 0.15) notes.push({ text: `You trained ${hm(total)}, ${Math.round(Math.abs(share - 1) * 100)}% ${share > 1 ? "more" : "less"} than an average week.`, tone: share > 1.3 ? "watch" : "plain" });
  const hrv = of("hrv");
  const hrvUsual = hrv.raw != null && hrv.diff != null ? hrv.raw - hrv.diff : null;
  if (hrvUsual && Math.abs(hrv.diff! / hrvUsual) >= 0.05) notes.push({ text: `HRV averaged ${hrv.now}, ${round(Math.abs(hrv.diff!))} ${hrv.diff! > 0 ? "above" : "below"} the four weeks before.`, tone: hrv.diff! > 0 ? "good" : "watch" });
  const resting = of("resting");
  if (resting.diff != null && Math.abs(resting.diff) >= 2) notes.push({ text: `Resting heart rate averaged ${resting.now}, ${round(Math.abs(resting.diff))} ${resting.diff > 0 ? "above" : "below"} the four weeks before.`, tone: resting.diff > 0 ? "watch" : "good" });
  if (scored.length >= 4) notes.push({ text: `Your readiest morning was ${longDate(scored[0]!.d).split(",")[0]} at ${round(scored[0]!.r)}. The lowest was ${longDate(scored.at(-1)!.d).split(",")[0]} at ${round(scored.at(-1)!.r)}.`, tone: "plain" });

  // One thing only, the first that applies. A plain rule, and shown as a suggestion.
  const missed = due.length - done;
  const any = notes.length > 0 || workouts.length > 0 || logged.length > 0 || body.some((b) => b.raw != null) || table.some((t) => t.sleep || t.readiness);
  const focus =
    !any ? null
    : short != null && short >= 30 ? { title: "Get to bed earlier", why: `Going to bed ${Math.min(30, Math.round(short / 5) * 5)} minutes earlier is a start on the ${hm(short)} a night you are missing.` }
    : share != null && share > 1.3 ? { title: "Ease off a little", why: "You trained well above your average week. A lighter one gives that time to settle." }
    : missed >= 2 ? { title: "Plan a little less", why: `${missed} planned sessions did not happen. A plan you can finish is more use than a full one.` }
    : logged.length < 4 && !running ? { title: "Log more days", why: `${logged.length ? `Only ${plural(logged.length, "check-in")}` : "No check-ins"} this week. Past days can still be filled in.` }
    : total || short != null ? { title: "Keep it going", why: "Nothing this week asks for a change." }
    : null;

  const ahead = plan.filter((p) => p.date >= today && !p.workoutId && p.date <= addDays(today, 7)).slice(0, 6).map((p) => ({
    id: p.id, title: p.title, day: p.date === today ? "Today" : `${longDate(p.date).slice(0, 3)}, ${shortDate(p.date)}`,
    size: p.distanceM ? `${distance(p.distanceM, units)} ${units}` : p.durationS ? hm(p.durationS / 60) : "",
  }));

  const verdict = !any ? "Nothing recorded." : running ? "This week so far."
    : short != null && short >= 45 ? "A week short on sleep." : share != null && share > 1.3 ? "A big week." : due.length && !missed ? "Plan done." : share != null && share < 0.6 ? "A quiet week." : "A steady week.";
  const facts = [due.length ? `${done} of ${plural(due.length, "planned session")} done` : workouts.length ? plural(workouts.length, "workout") : null, sleep.now ? `${sleep.now} a night` : null].filter(Boolean);
  const fact = !any ? "There is no data for this week." : facts.length ? `${facts.join(", ")}.` : "Not enough yet to say more.";

  const first = data.dates[0]!;
  return {
    headline: { verdict, fact }, span: `${shortDate(monday)} to ${shortDate(sunday)}`, running, any, notes, focus, ahead, body, table, sessions, habits,
    due: due.length, done, latest: monday >= defaultWeek(today),
    earlier: monday > first ? addDays(monday, -7) : null, later: addDays(monday, 7) <= today ? addDays(monday, 7) : null,
    training: {
      any: workouts.length > 0, total: hm(total), count: plural(workouts.length, "workout"), run: run ? `${distance(run, units)} ${units} of running` : null,
      usual: usualWeek ? `An average week is ${hm(usualWeek)}` : null,
      bars: dates.map((date) => {
        const sum = minutes(workouts.filter((w) => w.date === date));
        return { value: sum || null, label: "MTWTFSS"[weekday(date)]!, tip: `${shortDate(date)} · ${sum ? hm(sum) : "no workouts"}` };
      }),
    },
  };
}
