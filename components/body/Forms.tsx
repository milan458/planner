"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { logWeight, setHeight } from "@/app/(dash)/body/actions";
import { Button } from "@/components/ui/Button";
import { weightUnit, type Units } from "@/lib/format";

function Entry({ action, button, saved, children }: { action: typeof logWeight; button: string; saved: string; children: ReactNode }) {
  const [state, submit, busy] = useActionState(action, { error: null, saved: 0 });
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.saved) form.current?.reset();
  }, [state.saved]);
  return (
    <form
      ref={form}
      className="flex flex-col gap-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
    >
      <div className="flex gap-2 *:min-w-0 *:flex-1">{children}</div>
      <Button type="submit" disabled={busy}>
        {button}
      </Button>
      <p role="status" className={`text-[13px] empty:hidden ${state.error ? "text-amber" : "text-mint"}`}>
        {state.error ?? (state.saved ? saved : null)}
      </p>
    </form>
  );
}
const label = "flex flex-col gap-1.5 text-xs text-mut";

export function WeightForm({ today, units }: { today: string; units: Units }) {
  return (
    <Entry action={logWeight} button="Save weight" saved="Saved.">
      <label className={label}>
        Weight, {weightUnit(units)}
        <input name="weight" type="number" step="any" min={0} required className="field text-sm" />
      </label>
      <label className={label}>
        Day
        <input name="date" type="date" required max={today} defaultValue={today} className="field text-sm" />
      </label>
    </Entry>
  );
}

export function HeightForm({ cm, units }: { cm: number | null; units: Units }) {
  const inches = cm == null ? null : Math.round(cm / 2.54);
  return (
    <Entry key={cm} action={setHeight} button="Save height" saved="Saved.">
      {units === "mi" ? (
        <>
          <label className={label}>
            Feet
            <input name="feet" type="number" min={3} max={8} required defaultValue={inches == null ? "" : Math.floor(inches / 12)} className="field text-sm" />
          </label>
          <label className={label}>
            Inches
            <input name="inches" type="number" step="any" min={0} max={11.9} defaultValue={inches == null ? "" : inches % 12} className="field text-sm" />
          </label>
        </>
      ) : (
        <label className={label}>
          Height, cm
          <input name="height" type="number" step="any" min={100} max={250} required defaultValue={cm ?? ""} className="field text-sm" />
        </label>
      )}
    </Entry>
  );
}
