import type { Metadata } from "next";
import { Bars } from "@/components/charts/Bars";
import { EnergyChart } from "@/components/charts/EnergyChart";
import { SleepDial } from "@/components/charts/SleepDial";
import { Sparkline } from "@/components/charts/Sparkline";
import { Screen } from "@/components/shell/Screen";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Count } from "@/components/ui/Count";
import { Gap } from "@/components/ui/Gap";
import { Ring } from "@/components/ui/Ring";
import { span3, span4, span6 } from "@/components/ui/spans";
import { AskBar } from "@/components/today/AskBar";
import { assistants } from "@/lib/assistant";
import { readAssistant } from "@/lib/assistant/run";
import { clash, readEvents } from "@/lib/calendars";
import { readCheckin } from "@/lib/data/checkin";
import { readPlan } from "@/lib/data/plan";
import { clock } from "@/lib/date";
import { dataset, load } from "@/lib/server";
import { todayView } from "@/lib/views/today";

export const metadata: Metadata = { title: "Today" };

const parts = [["hrv", "HRV"], ["sleep", "Sleep"], ["pulse", "Pulse"], ["load", "Load"]] as const;

export default function TodayPage() {
  const { db, demo, settings, now } = load();
  const data = dataset();
  const plan = readPlan(db, now.date, now.date, data.workouts).filter((p) => p.kind !== "event");
  const helper = readAssistant();
  const next = plan.find((p) => !p.workoutId);
  const busy = next && clash(readEvents(db, now.date, now.date), next);
  const v = todayView({ data, settings, now, demo, checkin: readCheckin(db, now.date), plan: next ?? plan[0] ?? null });
  const { score, usual, scores } = v.readiness;
  const passed = v.energy && v.energy.values.slice(0, Math.max(1, Math.floor(now.hour) - 5));
  const peak = passed && Math.max(...passed);
  // Early in the day energy is still climbing, so there is no peak to name yet.
  const climbing = passed && now.hour < 22 && passed.length < v.energy!.values.length && v.energy!.values[passed.length]! > peak!;
  const water = Math.min(1, v.water.ml / v.water.goal);

  return (
    <Screen {...v.headline}>
      <AskBar helper={helper && { name: assistants[helper.id].name, goes: assistants[helper.id].away ? assistants[helper.id].goes : null }} />
      <Card label="Readiness" note={usual == null ? "Out of 100" : `Usual ${Math.round(usual)}, last 90 days`} className={span3}>
        <Ring value={score} label={score == null ? "No readiness score yet" : `Readiness ${Math.round(score)} out of 100`}>
          {score == null ? <span className="num text-[44px] text-mut">–</span> : <Count value={Math.round(score)} intro className="num text-[60px]" />}
          <span className="text-xs text-mut">{score == null ? "no score yet" : "out of 100"}</span>
        </Ring>
        <dl className="grid grid-cols-4 gap-2.5">
          {parts.map(([key, name]) => {
            const part = scores[key];
            return (
              <div key={key} className="flex flex-col">
                <dt className="order-2 text-[11px] text-mut">{name}</dt>
                <dd className="font-display text-lg font-medium">{part == null ? "–" : Math.round(part)}</dd>
                <dd aria-hidden="true" className="order-3 mt-1.5 h-[3px] rounded-full bg-white/12">
                  {part != null && <i className="block h-full rounded-full bg-cream" style={{ width: `${part}%` }} />}
                </dd>
              </div>
            );
          })}
        </dl>
      </Card>

      <Card label="Energy through the day" note={demo ? "Dashed is the forecast" : "Estimate. Dashed is the forecast"} className={`${span6} pb-[34px]`}>
        {v.energy && passed ? (
          <>
            <p className="text-[13px] text-mut">
              {climbing ? (
                <>
                  <span className="num text-[28px] text-ink">Rising</span> through the morning.
                </>
              ) : (
                <>
                  <span className="num text-[28px] text-ink">{peak}</span> peak so far, at {clock(6 + passed.indexOf(peak!)).replace(":00", "")}.
                </>
              )}{" "}
              Wind down from {clock(v.energy.windDown).replace(":00", "")}.
            </p>
            <EnergyChart {...v.energy} />
          </>
        ) : (
          <Gap>This estimate starts from last night’s sleep, and there is none yet.</Gap>
        )}
      </Card>

      <div className={`${span3} flex min-w-0 flex-col gap-3.5`}>
        <Card label="HRV" note={v.hrv.state.text} noteTone={v.hrv.state.good ? "good" : "mut"} className="flex-1 justify-between">
          <p className="text-mut">
            <span className="num text-[34px] text-ink">{v.hrv.value == null ? "–" : Math.round(v.hrv.value)}</span> ms
          </p>
          <Sparkline data={v.hrv.trend} band={v.hrv.range} label={`HRV for the last 14 days. ${v.hrv.state.text}. ${v.hrv.normal}.`} />
          <p className="text-xs text-mut">{v.hrv.normal}</p>
        </Card>
        <Card label={v.resting.label} note={v.resting.state.text} noteTone={v.resting.state.good ? "good" : "mut"} className="flex-1 justify-between">
          <p className="text-mut">
            <span className="num text-[34px] text-ink">{v.resting.value == null ? "–" : Math.round(v.resting.value)}</span> bpm
          </p>
          <Bars
            tone="mint"
            className="h-11"
            data={v.resting.trend}
            // Not from zero: the interest is in the few beats either way.
            from={Math.min(...v.resting.trend.map((d) => d.value ?? Infinity).filter(Number.isFinite), 999) - 5}
            label={`${v.resting.label} for the last 14 days. ${v.resting.state.text}. ${v.resting.normal}.`}
          />
          <p className="text-xs text-mut">{v.resting.normal}</p>
        </Card>
      </div>

      <Card
        label="Today’s session"
        note={v.session?.when}
        noteTone={v.session?.done ? "good" : "mut"}
        className={`${span4} min-h-[255px]`}
        style={{ background: "linear-gradient(90deg,rgba(5,7,15,.94) 0%,rgba(5,7,15,.66) 50%,rgba(5,7,15,.12) 100%), linear-gradient(180deg,rgba(5,7,15,.55),transparent 30%), url(/session.jpg) center/cover" }}
      >
        <div className="mt-auto flex flex-col gap-2.5">
          <p className="num text-[34px]">{v.session?.title ?? "Nothing planned"}</p>
          <p className="max-w-[260px] text-mut">{v.session ? v.session.note : "A rest day, or add a session on the Calendar."}</p>
          {v.session && (
            <div className="flex flex-wrap gap-2">
              {v.session.stats.map((s) => (
                <Chip key={s.value + s.label}>
                  <b>{s.value}</b> {s.label}
                </Chip>
              ))}
            </div>
          )}
          {busy && <p className="text-[13px] text-amber">{busy}</p>}
          <ButtonLink href={`/calendar?day=${now.date}`} className="self-start">
            Open the plan
          </ButtonLink>
        </div>
      </Card>

      <Card label="Sleep" note={v.sleep?.note} className={`${span4} min-h-[255px]`}>
        {v.sleep ? <SleepDial {...v.sleep} /> : <Gap>No sleep recorded for last night yet.</Gap>}
      </Card>

      <div className={`${span4} grid min-w-0 grid-cols-2 gap-3.5 max-phone:grid-cols-1`}>
        <Card label="Water" className="min-h-[255px] max-phone:min-h-[220px]">
          <p className="text-mut">
            <span className="num text-[30px] text-ink">{(v.water.ml / 1000).toFixed(1)}</span> of {(v.water.goal / 1000).toFixed(1)} L
          </p>
          <div role="img" aria-label={`Water at ${Math.round(water * 100)} percent of today’s goal`} className="relative min-h-[92px] flex-1 overflow-hidden rounded-[14px] border border-line bg-white/5">
            <i className="absolute inset-x-0 bottom-0 bg-linear-to-b from-[rgba(76,125,255,.95)] to-[rgba(46,80,210,.6)] shadow-[0_0_30px_rgba(76,125,255,.7)]" style={{ height: `${water * 100}%`, borderTop: water ? "2px solid #DDE7FF" : undefined }} />
          </div>
        </Card>
        <Card label="Steps" className="min-h-[255px] max-phone:min-h-[220px]">
          <p className="text-mut">
            <span className="num text-[30px] text-ink">{v.steps.value ?? "–"}</span> yesterday
          </p>
          <Bars data={v.steps.days} className="flex-1" label={`Steps for the last seven days. ${v.steps.days.map((d) => d.tip).join(", ")}.`} />
        </Card>
      </div>
    </Screen>
  );
}
