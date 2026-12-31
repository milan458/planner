import type { Metadata } from "next";
import { Bars } from "@/components/charts/Bars";
import { NightBars } from "@/components/charts/NightBars";
import { RhythmChart } from "@/components/charts/RhythmChart";
import { SleepDial } from "@/components/charts/SleepDial";
import { Screen } from "@/components/shell/Screen";
import { Arrow } from "@/components/ui/Arrow";
import { Card } from "@/components/ui/Card";
import { Gap } from "@/components/ui/Gap";
import { span4, span8 } from "@/components/ui/spans";
import { addDays, isDate, longDate } from "@/lib/date";
import { hm, plural } from "@/lib/format";
import { dataset, load } from "@/lib/server";
import { sleepView } from "@/lib/views/sleep";

export const metadata: Metadata = { title: "Sleep" };

export default async function SleepPage({ searchParams }: { searchParams: Promise<{ night?: string }> }) {
  const { night } = await searchParams;
  const { now, settings } = load();
  const asked = isDate(night) && night <= now.date && night >= addDays(now.date, -400) ? night : undefined;
  const goal = settings.sleepGoalMin;
  const v = sleepView(dataset(), now.date, goal, asked);
  const link = (date: string | null) => date && `/sleep?night=${date}`;
  const { week, rhythm } = v;

  return (
    <Screen {...v.headline}>
      <Card label="Nights" note={v.span} className={`${span8} min-h-[360px]`}>
        <div className="flex flex-1 items-center gap-2 max-phone:flex-wrap max-phone:justify-between">
          <Arrow back href={link(v.earlier)} name="Earlier nights" />
          <div className="flex min-w-0 flex-1 self-stretch max-phone:-order-1 max-phone:basis-full">
            {v.nights.some((n) => n.asleep != null) ? <NightBars nights={v.nights} goalMin={goal} /> : <Gap>Nothing recorded in these two weeks.</Gap>}
          </div>
          <Arrow href={link(v.later)} name="Later nights" />
        </div>
      </Card>

      <Card label={longDate(v.picked)} className={`${span4} max-wide:col-span-12! min-h-[360px] max-phone:col-span-1!`}>
        {v.night ? <SleepDial key={v.picked} {...v.night} when={longDate(v.picked)} /> : <Gap>No sleep recorded for this night.</Gap>}
        <div className="flex items-center justify-between gap-2">
          <Arrow back href={link(v.previousNight)} name="Night before" />
          <p className="text-center text-[13px] text-mut">{v.night?.inBed ?? ""}</p>
          <Arrow href={link(v.nextNight)} name="Night after" />
        </div>
      </Card>

      <Card label="Bedtime and wake time" note={v.span} className={`${span4} min-h-[330px]`}>
        {rhythm ? (
          <>
            <div>
              <p className="text-mut">
                <span className="num text-[30px] text-ink">±{hm(rhythm.bedVaries)}</span> at bedtime
              </p>
              <p className="text-[13px] text-mut">
                Usually {rhythm.bed} to {rhythm.wake}. Waking varies by {hm(rhythm.wakeVaries)}.
              </p>
            </div>
            <RhythmChart nights={v.nights} label={`Sleep times over 14 nights. Bedtime is usually ${rhythm.bed}, give or take ${hm(rhythm.bedVaries)}. Waking is usually ${rhythm.wake}, give or take ${hm(rhythm.wakeVaries)}.`} />
          </>
        ) : (
          <Gap>This needs 5 nights in these two weeks.</Gap>
        )}
      </Card>

      <Card label="This week" note={week.recorded ? `${week.recorded} of 7 nights recorded` : undefined} className={`${span4} min-h-[330px]`}>
        {week.recorded ? (
          <>
            <div>
              <p className="text-mut">
                <span className="num text-[30px] text-ink">{hm(Math.abs(week.short))}</span> {week.short > 0 ? "short of" : "over"} your goal
              </p>
              <p className="text-[13px] text-mut">
                {week.average} a night on average. Your goal is {hm(goal)}.
              </p>
            </div>
            <Bars tone="blue" className="min-h-[150px] flex-1" data={week.days} label={`Sleep over the last 7 nights. ${week.days.map((d) => d.tip).join(", ")}.`} />
          </>
        ) : (
          <Gap>No sleep recorded in the last 7 nights.</Gap>
        )}
      </Card>

      <Card label="Against your usual" note="60 nights before" className={`${span4} max-wide:col-span-12! min-h-[330px] max-phone:col-span-1!`}>
        {v.usual.some((s) => s.now != null) ? (
          <table className="w-full flex-1 text-left">
            <thead className="text-xs text-mut">
              <tr>
                <th scope="col" className="font-normal">Stage</th>
                <th scope="col" className="text-right font-normal">This night</th>
                <th scope="col" className="text-right font-normal">Usual</th>
                <th scope="col" className="text-right font-normal">Change</th>
              </tr>
            </thead>
            <tbody>
              {v.usual.map((s) => {
                const diff = s.now == null || s.usual == null ? null : Math.round(s.now) - Math.round(s.usual);
                return (
                  <tr key={s.key} className="border-t border-line">
                    <th scope="row" className="font-medium">{s.name}</th>
                    <td className="text-right font-semibold tabular-nums">{s.now == null ? "–" : hm(s.now)}</td>
                    <td className="text-right text-mut tabular-nums">{s.usual == null ? "–" : hm(s.usual)}</td>
                    <td className="text-right text-mut tabular-nums">{diff == null ? "–" : diff === 0 ? "Same" : `${diff > 0 ? "+" : "−"}${hm(Math.abs(diff))}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <Gap>{v.night ? "Your device sent no sleep stages for this night." : "No sleep recorded for this night."}</Gap>
        )}
        {v.usual.some((s) => s.now != null) && v.usual.every((s) => s.usual == null) && <p className="text-xs text-mut">Usual needs {plural(14, "night")} before this one.</p>}
      </Card>
    </Screen>
  );
}
