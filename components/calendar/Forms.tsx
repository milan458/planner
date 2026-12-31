"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { deleteSession, deleteSet, saveMove, saveSession, saveSet, type FormState } from "@/app/(dash)/calendar/actions";
import { Button } from "@/components/ui/Button";
import { MoveForm } from "@/components/plan/MoveForm";
import { typeNames, workoutTypes } from "@/lib/data/types";
import { weight, weightUnit, type Units } from "@/lib/format";

const start: FormState = { error: null, saved: 0 };

function Entry({ action, className, button, children }: { action: typeof saveSession; className: string; button: string; children: ReactNode }) {
  const [state, submit, busy] = useActionState(action, start);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.saved) form.current?.reset();
  }, [state.saved]);
  return (
    <form
      ref={form}
      className={className}
      onSubmit={(e) => {
        // Handled here so a refused form keeps what was typed.
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
    >
      {children}
      <Button type="submit" disabled={busy} className="self-end">
        {button}
      </Button>
      <p role="status" className={state.error ? "col-span-full text-[13px] text-amber" : "sr-only"}>
        {state.error}
      </p>
    </form>
  );
}

export function PlanForm({ date, units }: { date: string; units: Units }) {
  return (
    <Entry action={saveSession} button="Add to plan" className="grid grid-cols-2 gap-2">
      <input type="hidden" name="date" value={date} />
      <select name="type" aria-label="Kind of session" className="field" defaultValue="run">
        {workoutTypes.map((t) => (
          <option key={t} value={t}>
            {typeNames[t]}
          </option>
        ))}
      </select>
      <input name="title" aria-label="Name" placeholder="Name" maxLength={60} className="field" />
      <input name="distance" type="number" step="any" min={0} aria-label={`Distance in ${units}`} placeholder={units} className="field" />
      <input name="minutes" type="number" min={1} max={1440} aria-label="Length in minutes" placeholder="Minutes" className="field" />
      <input name="time" type="time" aria-label="Start time" className="field" />
    </Entry>
  );
}

export function SetForm({ date, units }: { date: string; units: Units }) {
  const unit = weightUnit(units);
  return (
    <Entry action={saveSet} button="Add" className="grid grid-cols-[1fr_1fr_1.2fr_auto] gap-1.5">
      <input type="hidden" name="date" value={date} />
      <input name="exercise" required aria-label="Exercise" placeholder="Exercise, such as Squat" maxLength={60} className="field col-span-full" />
      <input name="sets" required type="number" min={1} max={30} aria-label="Sets" placeholder="Sets" className="field px-3!" />
      <input name="reps" required type="number" min={1} max={200} aria-label="Reps" placeholder="Reps" className="field px-3!" />
      <input name="weight" type="number" step="any" min={0} max={1000} aria-label={`Weight in ${unit}`} placeholder={unit} className="field px-3!" />
    </Entry>
  );
}

export function RemoveButton({ kind, id, name }: { kind: "session" | "set"; id: number; name: string }) {
  return (
    <form action={kind === "session" ? deleteSession : deleteSet}>
      <input type="hidden" name="id" value={id} />
      <button aria-label={`Remove ${name}`} className="flex size-11 items-center justify-center rounded-full text-mut hover:bg-white/8 hover:text-ink">
        <svg viewBox="0 0 12 12" aria-hidden="true" className="size-3 fill-none stroke-current" strokeWidth="1.6" strokeLinecap="round">
          <path d="M1 1l10 10M11 1L1 11" />
        </svg>
      </button>
    </form>
  );
}

export const MoveSession = ({ id, date, name }: { id: number; date: string; name: string }) => <MoveForm action={saveMove} id={String(id)} date={date} name={name} />;

/** One exercise from the plan: what to aim for, and a form that already holds it. */
export function LiftForm({ date, units, name, sets, reps, weightKg }: { date: string; units: Units; name: string; sets: number; reps: number; weightKg: number | null }) {
  const unit = weightUnit(units);
  const count = name.includes("seconds") ? "Seconds" : "Reps";
  return (
    <Entry action={saveSet} button="Log" className="grid grid-cols-[1fr_1fr_1.2fr_auto] gap-1.5">
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="exercise" value={name} />
      {[
        { key: "sets", label: "Sets", value: sets },
        { key: "reps", label: count, value: reps },
        { key: "weight", label: unit, value: weightKg ? weight(weightKg, units) : "" },
      ].map((f) => (
        <label key={f.key} className="flex flex-col gap-1 text-xs text-mut">
          <span>
            {f.label}
            <span className="sr-only"> of {name}</span>
          </span>
          <input name={f.key} required={f.key !== "weight"} type="number" step={f.key === "weight" ? "any" : 1} min={f.key === "weight" ? 0 : 1} max={f.key === "weight" ? 1000 : 200} defaultValue={f.value} className="field px-3! text-sm" />
        </label>
      ))}
    </Entry>
  );
}
