"use client";

import { useActionState, useState, type ReactNode } from "react";
import { buildPlan } from "@/app/(dash)/plan/actions";
import { Button } from "@/components/ui/Button";
import type { Units } from "@/lib/format";
import { goals, kits, type Goal } from "@/lib/plans/types";

const names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="flex min-w-0 flex-col gap-1.5 text-xs text-mut">
    {label}
    {children}
    {hint && <span>{hint}</span>}
  </label>
);

function Days({ legend, name, days, set }: { legend: string; name: string; days: number[]; set: (days: number[]) => void }) {
  return (
    <fieldset className="col-span-full">
      <legend className="pb-1.5 text-xs text-mut">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {names.map((n, d) => (
          <label key={n} className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border border-white/40 px-3.5 font-medium text-mut has-checked:border-cream has-checked:bg-cream has-checked:text-cream-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-cream">
            <input type="checkbox" name={name} value={d} checked={days.includes(d)} onChange={() => set(days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort())} className="sr-only" />
            <span aria-hidden="true">{n.slice(0, 3)}</span>
            <span className="sr-only">{n}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type Props = { units: Units; week: string; long: string; from: string | null; goal: Goal; raceDate: string; today: string };

export function PlanMaker({ units, week, long, from, goal: firstGoal, raceDate, today }: Props) {
  const [state, submit, busy] = useActionState(buildPlan, { error: null, saved: 0 });
  const [on, setOn] = useState({ runs: true, strength: true });
  const [goal, setGoal] = useState<Goal>(firstGoal);
  const [runDays, setRunDays] = useState([1, 3, 6]);
  const [liftDays, setLiftDays] = useState([0, 4]);
  const [longDay, setLongDay] = useState(6);
  const long_ = runDays.includes(longDay) ? longDay : (runDays.at(-1) ?? 6);

  return (
    <form
      className="flex flex-1 flex-col gap-5"
      onSubmit={(e) => {
        // Handled here so a refused form keeps what was typed.
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
    >
      {(["runs", "strength"] as const).map((part) => (
        <section key={part} aria-label={part === "runs" ? "Runs" : "Strength"} className="flex flex-col gap-3 border-t border-line pt-3 first:border-0 first:pt-0">
          <label className="flex min-h-11 cursor-pointer items-center gap-3 self-start font-display text-lg font-medium">
            <input type="checkbox" name={part} checked={on[part]} onChange={() => setOn({ ...on, [part]: !on[part] })} className="size-5 accent-cream" />
            {part === "runs" ? "Runs" : "Strength"}
          </label>
          {part === "runs" && on.runs && (
            <div className="grid grid-cols-3 items-start gap-3 max-phone:grid-cols-1">
              <Field label="Training for">
                <select name="goal" value={goal} onChange={(e) => setGoal(e.target.value as Goal)} className="field text-sm">
                  {Object.entries(goals).map(([key, g]) => (
                    <option key={key} value={key}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </Field>
              {goal === "fitness" ? (
                <Field label="How long">
                  <select name="weeks" defaultValue={8} className="field text-sm">
                    {[6, 8, 12, 16].map((w) => (
                      <option key={w} value={w}>
                        {w} weeks
                      </option>
                    ))}
                  </select>
                </Field>
              ) : (
                <Field label="Race day">
                  <input name="raceDate" type="date" required min={today} defaultValue={raceDate} className="field text-sm" />
                </Field>
              )}
              <Field label="Long run on">
                <select name="longDay" value={long_} onChange={(e) => setLongDay(Number(e.target.value))} className="field text-sm">
                  {(runDays.length ? runDays : [6]).map((d) => (
                    <option key={d} value={d}>
                      {names[d]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={`${units === "km" ? "Kilometres" : "Miles"} a week now`}>
                <input name="week" type="number" step="any" min={0} max={250} required defaultValue={week} className="field text-sm" />
              </Field>
              <Field label={`Longest recent run, ${units}`}>
                <input name="long" type="number" step="any" min={0} max={100} required defaultValue={long} className="field text-sm" />
              </Field>
              <p className="self-end text-xs text-mut">{from ?? "There are no recent runs to read, so fill in both. Zero is fine."}</p>
              <Days legend="Days you can run" name="runDay" days={runDays} set={setRunDays} />
            </div>
          )}
          {part === "strength" && on.strength && (
            <div className="grid grid-cols-3 items-start gap-3 max-phone:grid-cols-1">
              <Field label="You have">
                <select name="kit" defaultValue="gym" className="field text-sm">
                  {Object.entries(kits).map(([key, name]) => (
                    <option key={key} value={key}>
                      {name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Time for each session">
                <select name="minutes" defaultValue={45} className="field text-sm">
                  {[30, 45, 60].map((m) => (
                    <option key={m} value={m}>
                      {m} minutes
                    </option>
                  ))}
                </select>
              </Field>
              {!on.runs && (
                <Field label="How long">
                  <select name="weeks" defaultValue={8} className="field text-sm">
                    {[6, 8, 12, 16].map((w) => (
                      <option key={w} value={w}>
                        {w} weeks
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Days legend="Days for strength, up to 4" name="strengthDay" days={liftDays} set={setLiftDays} />
            </div>
          )}
        </section>
      ))}
      <div className="mt-auto flex flex-wrap items-center justify-end gap-3">
        <p role="status" className="text-[13px] text-amber empty:hidden">
          {state.error}
        </p>
        <Button type="submit" disabled={busy}>
          Build my plan
        </Button>
      </div>
    </form>
  );
}
