import type { Metadata } from "next";
import Link from "next/link";
import { Bars } from "@/components/charts/Bars";
import { LineChart } from "@/components/charts/LineChart";
import { Screen } from "@/components/shell/Screen";
import { MuscleFigure } from "@/components/training/MuscleFigure";
import { Card } from "@/components/ui/Card";
import { Gap } from "@/components/ui/Gap";
import { span3, span4, span5 } from "@/components/ui/spans";
import { addDays, shortDate } from "@/lib/date";
import { hm } from "@/lib/format";
import { muscleNames, muscles } from "@/lib/metrics/muscles";
import { dataset, load } from "@/lib/server";
import { trainingView } from "@/lib/views/training";

export const metadata: Metadata = { title: "Training" };

// One hue, light to dark, because effort has an order.
const efforts = [["easy", "Easy", "#BFD0FF"], ["moderate", "Moderate", "#7398FF"], ["hard", "Hard", "#3A5FE0"]] as const;

export default function TrainingPage() {
  const { db, settings, now } = load();
  const sets = new Map<string, { exercise: string; sets: number }[]>();
  for (const row of db.all<{ date: string; exercise: string; sets: number }>("SELECT date, exercise, sets FROM strength_set WHERE date >= ?", addDays(now.date, -14)))
    sets.set(row.date, [...(sets.get(row.date) ?? []), row]);
  const v = trainingView(dataset(), settings, sets);
  const { fitness, mix } = v;
  const known = mix.easy + mix.moderate + mix.hard;
  const last = fitness.series.length - 1;

  return (
    <Screen {...v.headline}>
      <Card label="Muscle activity" note="Estimate from workout type" className={`${span4} min-h-[380px]`}>
        {v.muscles ? <MuscleFigure activity={v.muscles.activity} /> : <Gap>No workouts in the last two weeks.</Gap>}
      </Card>

      <Card label="Recovery" note="Estimate" className={`${span3} min-h-[380px]`}>
        {v.muscles ? (
          <dl className="flex flex-1 flex-col justify-between gap-2">
            {[...muscles].sort((a, b) => v.muscles!.recovered[a] - v.muscles!.recovered[b]).map((m) => {
              const pct = Math.round(v.muscles!.recovered[m] * 100);
              return (
                <div key={m} className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1.5 text-[13px]">
                  <dt>{muscleNames[m]}</dt>
                  <dd className={pct < 50 ? "text-amber" : "text-mut"}>{pct}%</dd>
                  <dd aria-hidden="true" className="col-span-2 h-1 rounded-full bg-white/12">
                    <i className={`block h-full rounded-full ${pct < 50 ? "bg-amber" : "bg-mint"}`} style={{ width: `${pct}%` }} />
                  </dd>
                </div>
              );
            })}
          </dl>
        ) : (
          <Gap>No workouts in the last two weeks.</Gap>
        )}
      </Card>

      <Card label="Recent sessions" note={v.summary} className={`${span5} min-h-[380px]`}>
        {v.recent.length ? (
          <ul className="flex flex-1 flex-col justify-between">
            {v.recent.map((w) => (
              <li key={w.id} className="border-t border-line first:border-0">
                <Link href={`/calendar?day=${w.date}`} className="grid min-h-11 grid-cols-[1fr_auto_auto] items-center gap-4 rounded-lg px-1 py-1 hover:bg-white/5">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{w.name}</span>
                    <span className="block text-xs text-mut">
                      {w.day} · {w.detail}
                    </span>
                  </span>
                  <span className="text-right text-xs text-mut">{w.hr == null ? "no heart rate" : `${w.hr} bpm`}</span>
                  <span className="w-12 text-right">
                    <span className="num text-xl">{w.load ?? "–"}</span>
                    <span className="block text-[11px] text-mut">load</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Gap>Workouts appear here after the first sync.</Gap>
        )}
      </Card>

      <Card label="Fitness and fatigue" note="Last 12 weeks" className={`${span5} min-h-[270px]`}>
        {fitness.now != null && fitness.fatigue != null ? (
          <>
            <div className="flex gap-6 text-mut">
              <p className="flex items-center gap-2">
                <i aria-hidden="true" className="h-0.5 w-4 bg-blue" />
                Fitness <span className="num text-[22px] text-ink">{Math.round(fitness.now)}</span>
              </p>
              <p className="flex items-center gap-2">
                <i aria-hidden="true" className="h-0.5 w-4 bg-cream" />
                Fatigue <span className="num text-[22px] text-ink">{Math.round(fitness.fatigue)}</span>
              </p>
            </div>
            <LineChart
              min={0}
              label={`Fitness and fatigue over 12 weeks. Fitness is now ${Math.round(fitness.now)} and fatigue ${Math.round(fitness.fatigue)}.`}
              series={[
                { name: "Fitness", color: "var(--blue)", values: fitness.series.map((s) => s.fitness), fill: true },
                { name: "Fatigue", color: "var(--cream)", values: fitness.series.map((s) => s.fatigue) },
              ]}
              tips={fitness.series.map((s, i) => ({
                x: i / last,
                text: `${shortDate(s.date)} · ${s.fitness == null ? "no data" : `fitness ${Math.round(s.fitness)}, fatigue ${Math.round(s.fatigue!)}`}`,
              }))}
              xLabels={[0, 0.5, 1].map((x) => ({ x, text: x === 1 ? "Today" : shortDate(fitness.series[Math.round(x * last)]!.date) }))}
            />
          </>
        ) : (
          <Gap>This needs two weeks of workouts with heart rate.</Gap>
        )}
      </Card>

      <Card label="Training load" note={v.load.usual == null ? undefined : `Usual week ${Math.round(v.load.usual)}`} className={`${span4} min-h-[270px]`}>
        <p className="text-mut">
          <span className="num text-[30px] text-ink">{v.hasWorkouts ? v.load.last7 : "–"}</span> in the last 7 days
        </p>
        <Bars tone="blue" className="min-h-[120px] flex-1" data={v.load.weeks} label={`Training load per week for 12 weeks. ${v.load.weeks.map((w) => w.tip).join(", ")}.`} />
        {v.load.unscored > 0 && <p className="text-xs text-mut">{v.load.unscored} recent without heart rate, not counted.</p>}
      </Card>

      <Card label="Effort mix" note="Last 4 weeks" className={`${span3} min-h-[270px]`}>
        {known > 0 ? (
          <>
            <p className="text-mut">
              <span className="num text-[30px] text-ink">{Math.round((mix.easy / known) * 100)}%</span> easy
            </p>
            <div role="img" aria-label={efforts.map(([k, name]) => `${name} ${Math.round((mix[k] / known) * 100)} percent`).join(", ")} className="flex h-4 gap-0.5 overflow-hidden rounded-full">
              {efforts.map(([k, name, color]) => mix[k] > 0 && <i key={k} title={`${name} · ${hm(mix[k])}`} style={{ width: `${(mix[k] / known) * 100}%`, background: color }} />)}
            </div>
            <dl className="mt-auto flex flex-col gap-2 text-[13px]">
              {efforts.map(([k, name, color]) => (
                <div key={k} className="flex items-center gap-2">
                  <i aria-hidden="true" className="size-2.5 rounded-full" style={{ background: color }} />
                  <dt className="flex-1">{name}</dt>
                  <dd className="text-mut">{hm(mix[k])}</dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-mut">By each session’s average heart rate.</p>
          </>
        ) : (
          <Gap>This needs workouts with heart rate.</Gap>
        )}
      </Card>
    </Screen>
  );
}
