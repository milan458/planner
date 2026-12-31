"use client";

import { useState, type ReactNode } from "react";
import { CardGrid } from "@/components/shell/CardGrid";
import { TopBar, type BarProps } from "@/components/shell/TopBar";
import { Pills } from "@/components/three/Pills";
import { Vessel } from "@/components/three/Vessel";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Count } from "@/components/ui/Count";
import { Slider } from "@/components/ui/Slider";
import { span3, span4, span5 } from "@/components/ui/spans";
import type { Checkin } from "@/lib/data/types";
import { clock } from "@/lib/date";
import { clamp, hm } from "@/lib/format";
import { caffeineAt, eveningHour, hoursInBed, tomorrowEstimate } from "@/lib/metrics";
import { AddForm } from "./AddForm";
import { BedtimeDial } from "./BedtimeDial";
import { CaffeineChart } from "./CaffeineChart";
import { useCheckin } from "./useCheckin";

type Props = {
  bar: BarProps; initial: Checkin; nowHour: number;
  /** Today's score, or for a day gone by, the score of the morning after it. */
  readiness: number | null;
  /** A day gone by, being looked at or filled in. */
  past: boolean; logged: boolean;
  /** The strip of days, under the headline. */
  children: ReactNode;
  goals: { waterMl: number; proteinG: number; sleepMin: number; supplements: string[] };
};

const feelings = [
  { word: "Drained", note: "Keep tonight easy or skip it." },
  { word: "Low", note: "A short easy session at most." },
  { word: "Okay", note: "Fine for something easy." },
  { word: "Good", note: "Enough in the tank for a session." },
  { word: "Great", note: "A good day to push." },
];
const drinks = [["Coffee", 95], ["Espresso", 63], ["Tea", 47]] as const;
const MAX_CUPS = 12;

const toTime = (hour: number) => {
  const m = Math.round(hour * 60) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
const fromTime = (text: string) => {
  const [h, m] = text.split(":").map(Number);
  return h == null || m == null || Number.isNaN(h + m) ? null : h + m / 60;
};
const quarter = (hour: number) => Math.floor(hour * 4) / 4;

export function CheckinBoard({ bar, initial, nowHour, readiness, past, logged, goals, children }: Props) {
  const { state, change, failed } = useCheckin(bar.date, initial);
  const [dose, setDose] = useState("");
  // On a day gone by "now" means nothing, so the time is always there to see and change.
  const usualTime = past ? "09:00" : "";
  const [doseTime, setDoseTime] = useState(usualTime);
  const day = past ? "that day" : "today";

  const taken = goals.supplements.map((_, i) => Boolean(state.supplements[i]));
  const takenCount = taken.filter(Boolean).length;
  const done = [state.waterMl >= goals.waterMl, state.proteinG >= goals.proteinG, takenCount === taken.length].filter(Boolean).length;

  const addWater = (ml: number) => change((s) => ({ waterMl: clamp(s.waterMl + ml, 0, 10_000) }));
  const addProtein = (g: number) => change((s) => ({ proteinG: clamp(s.proteinG + g, 0, 600) }));
  const addCup = (mg: number, t = fromTime(doseTime) ?? quarter(past ? 9 : nowHour)) =>
    change((s) => (s.cups.length >= MAX_CUPS ? {} : { cups: [...s.cups, { t, mg: clamp(Math.round(mg), 1, 600) }].sort((a, b) => a.t - b.t) }));

  const inBed = hoursInBed(state.bedtime, state.wake);
  const off = Math.round(inBed * 60 - goals.sleepMin);
  const goalText = hm(goals.sleepMin).replace("h 00m", " hours");
  const left = caffeineAt(state.cups, eveningHour(state.bedtime));
  const estimate = tomorrowEstimate({ hours: inBed, caffeine: left, energy: state.energy });
  const diff = readiness == null ? null : estimate - Math.round(readiness);
  const feeling = state.energy == null ? null : feelings[state.energy - 1]!;

  return (
    <main className="flex min-w-0 flex-col gap-3.5">
      <TopBar {...bar} verdict={past ? `${bar.dateLabel}.` : done === 3 ? "All done." : "Check in."} fact={past && !logged ? "Nothing logged yet." : `${done} of 3 daily goals done.`} />
      <p role="status" className={failed ? "px-1 text-amber" : "sr-only"}>
        {failed ? "Not saved. Check that Dayline is still running, then change anything to try again." : ""}
      </p>
      <CardGrid>
        {children}
        <Card label="Water" className={`${span3} min-h-[330px]`}>
          <div className="absolute top-10 -right-3 bottom-[118px] w-[56%] max-phone:right-2 max-phone:w-[45%]">
            <Vessel kind="glass" level={clamp(state.waterMl / (goals.waterMl * 1.2), 0, 1)} />
          </div>
          <div className="relative">
            <Count value={state.waterMl / 1000} digits={1} className="num text-[44px]" /> <span className="text-mut">L</span>
            <p className="text-[13px] text-mut">of {(goals.waterMl / 1000).toFixed(1)} L {day}</p>
          </div>
          <div className="relative mt-auto flex flex-col gap-1.5">
            <div className="flex gap-1.5">
              <Button variant="ghost" className="min-w-11 px-0!" aria-label="Remove 250 millilitres" onClick={() => addWater(-250)}>
                −
              </Button>
              <Button className="flex-1" onClick={() => addWater(250)}>+ 250 ml</Button>
            </div>
            <AddForm label="Millilitres of water to add" unit="ml" max={5000} onAdd={addWater} />
          </div>
        </Card>

        <Card label={past ? "That night" : "Tonight"} note={past && !logged ? "Carried over, not logged" : "Drag either end, or type"} className={`${span5} min-h-[330px]`}>
          <div className="flex flex-1 flex-wrap items-center justify-center gap-x-7 gap-y-4">
            <BedtimeDial bedtime={state.bedtime} wake={state.wake} onChange={(end, hour) => change({ [end]: hour })} />
            <div className="flex w-[150px] flex-col gap-3">
              {([["bedtime", "Bedtime"], ["wake", "Wake up"]] as const).map(([key, name]) => (
                <label key={key} className="flex flex-col gap-1 text-xs text-mut">
                  {name}
                  <input
                    type="time"
                    className="field font-display text-lg font-medium"
                    value={toTime(state[key])}
                    onChange={(e) => {
                      const hour = fromTime(e.target.value);
                      if (hour != null) change({ [key]: hour });
                    }}
                  />
                </label>
              ))}
              <p className="text-[13px] text-mut">{off === 0 ? `Right on your ${goalText}.` : `${hm(Math.abs(off))} ${off < 0 ? "under" : "over"} your ${goalText}.`}</p>
            </div>
          </div>
        </Card>

        <Card label="Energy" note={past ? "How did you feel?" : "How do you feel?"} className={`${span4} min-h-[330px]`}>
          <div className="flex flex-1 flex-col items-center justify-center gap-5">
            <div aria-hidden="true" className="orb relative size-24 transition-transform duration-700 ease-settle" style={{ transform: `scale(${0.7 + (state.energy ?? 3) * 0.1})`, opacity: state.energy == null ? 0.35 : 1 }}>
              <i className="-inset-3.5! border border-white/25" />
              <i className="-inset-1.5! border border-white/25 [animation-duration:5s]!" />
              <i className="bg-[radial-gradient(circle_at_35%_30%,#fff,#a9c1ff_40%,var(--blue))] shadow-[0_0_34px_rgba(76,125,255,.6)]" />
            </div>
            <p className="num text-2xl">{feeling?.word ?? "Not logged"}</p>
          </div>
          <Slider min={1} max={5} step={1} aria-label="Energy, from 1 drained to 5 great" aria-valuetext={feeling?.word ?? "Not logged"} value={state.energy ?? 3} onValue={(energy) => change({ energy })} onPointerUp={(e) => change({ energy: Number(e.currentTarget.value) })} />
          <p className="text-center text-[13px] text-mut">{feeling?.note ?? "Slide, or press 1 to 5."}</p>
        </Card>

        <Card label="Supplements" note={`${takenCount} of ${taken.length}`} noteTone={takenCount === taken.length ? "good" : "mut"} className={`${span3} min-h-[350px]`}>
          <div className="relative grid flex-1 grid-cols-2 gap-2.5">
            <Pills taken={taken} />
            {goals.supplements.map((name, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={taken[i]}
                onClick={() => change({ supplements: taken.map((t, j) => (i === j ? !t : t)) })}
                className="relative flex min-h-[120px] items-end justify-center rounded-[14px] border border-white/20 p-2 text-[13px] font-medium transition-colors duration-200 hover:bg-white/5 aria-pressed:border-2 aria-pressed:border-cream aria-pressed:bg-cream/8"
              >
                {taken[i] && <span className="absolute top-1.5 right-1.5 rounded-full bg-cream px-2 py-0.5 text-[11px] font-semibold text-cream-ink">Taken</span>}
                {name}
              </button>
            ))}
          </div>
        </Card>

        <Card label="Protein" className={`${span3} min-h-[350px]`}>
          <div className="absolute top-12 -right-3 bottom-[118px] w-[56%] max-phone:right-2 max-phone:w-[45%]">
            <Vessel kind="shaker" level={clamp(state.proteinG / (goals.proteinG * 1.15), 0, 1)} />
          </div>
          <div className="relative">
            <Count value={state.proteinG} className="num text-[44px]" /> <span className="text-mut">g</span>
            <p className="text-[13px] text-mut">of {goals.proteinG} g {day}</p>
          </div>
          <div className="relative mt-auto flex flex-col gap-1.5">
            <div className="flex gap-1.5">
              {[10, 20, 30].map((g) => (
                <Button key={g} variant="ghost" className="flex-1 px-0!" aria-label={`+${g} grams`} onClick={() => addProtein(g)}>
                  +{g}
                </Button>
              ))}
            </div>
            <AddForm label="Grams of protein to add" unit="g" max={300} onAdd={addProtein} />
          </div>
        </Card>

        <Card label="Caffeine" note={state.cups.length ? "Tap a cup to remove" : "Estimate"} className={`${span3} min-h-[350px]`}>
          <p className="text-[13px] text-mut">
            <Count value={Math.round(left)} className="num text-[28px] text-ink" /> mg left at bedtime
          </p>
          <CaffeineChart cups={state.cups} bedtime={state.bedtime} onRemove={(i) => change((s) => ({ cups: s.cups.filter((_, j) => j !== i) }))} />
          <div className="grid grid-cols-3 gap-1.5">
            {drinks.map(([name, mg]) => (
              <button key={name} type="button" onClick={() => addCup(mg)} className="min-h-11 rounded-xl border border-line bg-white/6 py-1 text-[13px] leading-tight font-medium hover:bg-white/10">
                +{mg} <span className="sr-only">{past ? "milligrams at the time below" : "milligrams now"}: </span>
                <small className="block text-[11px] font-normal text-mut">{name}</small>
              </button>
            ))}
          </div>
          <form
            className="grid grid-cols-[1fr_1.35fr_auto] gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (Number(dose) >= 1) addCup(Number(dose));
              setDose("");
              setDoseTime(usualTime);
            }}
          >
            <input className="field px-3!" type="number" min={1} max={600} placeholder="mg" aria-label="Milligrams of caffeine" value={dose} onChange={(e) => setDose(e.target.value)} />
            <input className="field px-2.5! text-[13px]" type="time" aria-label={past ? "Time you had it" : "Time you had it. Empty means now"} value={doseTime} onChange={(e) => setDoseTime(e.target.value)} />
            <Button type="submit" className="px-3.5!">
              Add
            </Button>
          </form>
        </Card>

        {past ? (
          <Card label="The morning after" className={`${span3} min-h-[350px]`}>
            <div>
              {readiness == null ? <span className="num text-[44px] text-mut">–</span> : <Count value={Math.round(readiness)} className="num text-[44px]" />} <span className="text-mut">readiness</span>
              <p className="text-[13px] text-mut">{readiness == null ? "There was no score the next morning." : "Your score the next morning"}</p>
            </div>
            {logged && <div className="mt-auto flex flex-col gap-3 text-[13px]">
              <Meter name="Planned time in bed" value={hm(inBed * 60)} share={inBed / 10} />
              <Meter name="Caffeine at bedtime" value={left < 40 ? "Low" : left < 90 ? "Some" : "High"} share={left / 150} />
            </div>}
          </Card>
        ) : (
        <Card label="Tomorrow" note="Estimate" className={`${span3} min-h-[350px]`}>
          <div>
            {readiness == null ? <span className="num text-[44px] text-mut">–</span> : <Count value={estimate} className="num text-[44px]" />} <span className="text-mut">readiness</span>
            <p className="text-[13px] text-mut">{diff == null ? "This guess starts from today’s score, and there is none yet." : diff === 0 ? "Same as today" : `${Math.abs(diff)} ${diff < 0 ? "below" : "above"} today`}</p>
          </div>
          <div className="mt-auto flex flex-col gap-3 text-[13px]">
            <Meter name="Tonight in bed" value={hm(inBed * 60)} share={inBed / 10} />
            <Meter name="Caffeine at bedtime" value={left < 40 ? "Low" : left < 90 ? "Some" : "High"} share={left / 150} />
            <p className="text-xs text-mut">A rough guess from your time in bed, caffeine and energy. Not medical advice.</p>
          </div>
        </Card>
        )}
      </CardGrid>
    </main>
  );
}

function Meter({ name, value, share }: { name: string; value: string; share: number }) {
  return (
    <div>
      <div className="flex justify-between">
        <span>{name}</span>
        <b>{value}</b>
      </div>
      <div aria-hidden="true" className="mt-1.5 h-2 rounded-full bg-white/14">
        <i className="block h-full rounded-full bg-blue transition-[width] duration-700 ease-settle" style={{ width: `${clamp(share, 0, 1) * 100}%` }} />
      </div>
    </div>
  );
}
