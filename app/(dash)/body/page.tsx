import type { Metadata } from "next";
import { HeightForm, WeightForm } from "@/components/body/Forms";
import { WeightChart } from "@/components/charts/WeightChart";
import { Screen } from "@/components/shell/Screen";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Gap } from "@/components/ui/Gap";
import { span4, span8 } from "@/components/ui/spans";
import { bands, bodyView, readWeights, showHeight } from "@/lib/data/body";
import { addDays, daysBetween, shortDate } from "@/lib/date";
import { clamp, LB, weightUnit } from "@/lib/format";
import { load } from "@/lib/server";
import { deleteWeight } from "./actions";

export const metadata: Metadata = { title: "Body" };
const [LOW, HIGH] = [15, 40];
const at = (bmi: number) => `${((clamp(bmi, LOW, HIGH) - LOW) / (HIGH - LOW)) * 100}%`;
const wide4 = `${span4} max-wide:col-span-12! max-phone:col-span-1!`;

export default function BodyPage() {
  const { db, settings, now } = load();
  const { units, heightCm } = settings;
  const all = readWeights(db, addDays(now.date, -365), now.date);
  const v = bodyView(all, heightCm, now.date, units);
  // Up to a year, but no wider than the readings.
  const from = all[0]?.date ?? now.date;
  const width = Math.max(28, daysBetween(from, now.date));
  const start = addDays(now.date, -width);
  const inUnit = (kg: number) => (units === "mi" ? kg * LB : kg);

  return (
    <Screen
      verdict={v.weight ? `${v.weight}.` : "No weight yet."}
      fact={!v.latest ? "Log it below to start." : v.old ? `That was on ${shortDate(v.latest.date)}. Time for a new one?` : (v.change ? `${v.change}.` : `Logged on ${shortDate(v.latest.date)}.`)}
    >
      <Card label="Weight" note={all.length ? "Each dot is one reading" : undefined} className={`${span8} min-h-[300px]`}>
        {all.length ? (
          <WeightChart
            label={`${all.length} weight readings since ${shortDate(from)}. The latest is ${v.weight} on ${shortDate(v.latest!.date)}.${v.change ? ` ${v.change}.` : ""}`}
            readings={all.map((w, i) => ({ x: daysBetween(start, w.date) / width, value: inUnit(w.kg), apart: i > 0 && daysBetween(all[i - 1]!.date, w.date) > 14, tip: `${shortDate(w.date)} · ${v.say(w.kg)}` }))}
            xLabels={[{ x: 0, text: shortDate(start) }, { x: 1, text: "Today" }]}
          />
        ) : (
          <Gap>Your readings will show here.</Gap>
        )}
        <p className="text-xs text-mut">Weight moves by a kilogram or two from day to day with water and food. Look at the direction over weeks, and weigh yourself at the same time of day.</p>
      </Card>

      <Card label="Log your weight" className={wide4}>
        <WeightForm today={now.date} units={units} />
        <div className="mt-auto border-t border-line pt-3">
          {heightCm ? (
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center justify-between">
                <span>Height {showHeight(heightCm, units)}</span>
                <span className="text-[13px] text-mut underline underline-offset-4">Change</span>
              </summary>
              <HeightForm cm={heightCm} units={units} />
            </details>
          ) : (
            <>
              <p className="pb-2 text-[13px]">BMI also needs your height. You enter it once.</p>
              <HeightForm cm={null} units={units} />
            </>
          )}
        </div>
      </Card>

      <Card label="BMI" note="Weight for your height" className={span8}>
        {v.bmi == null ? (
          <Gap>{v.latest ? "Add your height to see it." : heightCm ? "Log a weight to see it." : "Add your height and a weight to see it."}</Gap>
        ) : (
          <>
            <p>
              <span className="num text-[42px]">{v.bmi.toFixed(1)}</span> <span className="text-mut">{v.band!.name}</span>
            </p>
            <div role="img" aria-label={`BMI ${v.bmi.toFixed(1)}, in the group ${v.band!.name}. The groups change at 18.5, 25 and 30.`} className="relative pt-3 pb-5">
              <div className="flex h-3 gap-0.5 overflow-hidden rounded-full">
                {bands.map((b) => (
                  <i key={b.name} className={b === v.band ? "bg-blue" : "bg-white/16"} style={{ width: `${((Math.min(b.to, HIGH) - Math.max(b.from, LOW)) / (HIGH - LOW)) * 100}%` }} />
                ))}
              </div>
              <i className="absolute top-1 h-7 w-1 -translate-x-1/2 rounded-full bg-cream ring-2 ring-[#0b0f18]" style={{ left: at(v.bmi) }} />
              {[18.5, 25, 30].map((n) => (
                <span key={n} className="absolute bottom-0 -translate-x-1/2 text-[11px] text-mut" style={{ left: at(n) }}>
                  {n}
                </span>
              ))}
            </div>
            <p className="text-[13px]">
              {v.old && `From your weight on ${shortDate(v.latest!.date)}. `}For {showHeight(heightCm!, units)}, the healthy range is {v.range}.
            </p>
          </>
        )}
        <p className="max-w-[85ch] text-xs text-mut">
          BMI cannot tell muscle from fat or show where fat sits, so it often reads high for people who train a lot. The groups are the World Health Organization’s for adults, and do not suit children, teenagers or pregnancy. For many people of Asian descent, doctors use lower limits, often 23 and 27.5. It is a rough guide, not a diagnosis.
        </p>
      </Card>

      <Card label="Latest readings" className={wide4}>
        {all.length === 0 && <Gap>Nothing logged yet.</Gap>}
        <ul className="flex flex-col">
          {all.slice(-6).reverse().map((w) => (
            <li key={w.date} className="flex items-center gap-3 border-t border-line first:border-0">
              <span className="text-mut">{shortDate(w.date)}</span>
              <span className="ml-auto tabular-nums">{inUnit(w.kg).toFixed(1)} {weightUnit(units)}</span>
              <form action={deleteWeight}>
                <input type="hidden" name="date" value={w.date} />
                <Button type="submit" variant="ghost" className="border-0! bg-transparent! px-2! text-[13px] text-mut">
                  Remove<span className="sr-only"> {shortDate(w.date)}</span>
                </Button>
              </form>
            </li>
          ))}
        </ul>
        <p className="mt-auto text-xs text-mut">Dayline does not read a smart scale yet, so weight is typed in here.</p>
      </Card>
    </Screen>
  );
}
