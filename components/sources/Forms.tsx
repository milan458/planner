"use client";

import { useActionState, type ReactNode } from "react";
import { connectAssistant, connectCalendar, reconnect, saveSettings, syncNow, type Result } from "@/app/(dash)/sources/actions";
import { Button } from "@/components/ui/Button";
import { assistants, type AssistantId } from "@/lib/assistant";
import type { Settings } from "@/lib/settings";
import { GARMIN_KEY_PAGE, sources, type SourceId } from "@/lib/sources";

const Note = ({ result, busy }: { result: Result; busy?: string | false }) => (
  <p role="status" className={`text-[13px] ${busy || !result ? "text-mut" : result.ok ? "text-mint" : "text-amber"} empty:hidden`}>
    {busy || result?.text}
  </p>
);

export function SyncButton() {
  const [result, submit, busy] = useActionState(syncNow, null);
  return (
    <form action={submit} className="flex flex-wrap items-center justify-end gap-3">
      <Note result={result} busy={busy && "Syncing…"} />
      <Button type="submit" disabled={busy}>
        Sync now
      </Button>
    </form>
  );
}

export function Reconnect({ id, urgent }: { id: SourceId; urgent: boolean }) {
  const [result, submit, busy] = useActionState(reconnect, null);
  const { name, reconnect: kind } = sources[id];
  return (
    <form action={submit} className="flex flex-col items-end gap-1.5 max-phone:items-start">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap justify-end gap-1.5 max-phone:justify-start">
        {kind === "key" && (
          <>
            <a href={GARMIN_KEY_PAGE} target="_blank" rel="noreferrer" className="flex min-h-11 items-center rounded-full border border-line px-4 font-medium hover:bg-white/10">
              New key
            </a>
            <select name="days" aria-label="How long the key lasts" defaultValue="365" className="field w-auto!">
              {[30, 90, 180, 365].map((d) => (
                <option key={d} value={d}>
                  {d === 365 ? "1 year" : `${d} days`}
                </option>
              ))}
            </select>
          </>
        )}
        <Button type="submit" variant={urgent ? "primary" : "ghost"} disabled={busy} aria-label={kind === "key" ? `Use copied key for ${name}` : `Reconnect ${name}`}>
          {kind === "key" ? "Use copied key" : "Reconnect"}
        </Button>
      </div>
      <Note result={result} busy={busy && "Working…"} />
    </form>
  );
}

export function ConnectAssistant({ id }: { id: AssistantId }) {
  const [result, submit, busy] = useActionState(connectAssistant, null);
  return (
    <form action={submit} className="flex max-w-[340px] flex-col items-end gap-1.5 max-phone:items-start">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" disabled={busy}>
        Connect<span className="sr-only"> {assistants[id].name}</span>
      </Button>
      <Note result={result} busy={busy && "Trying it. This can take a minute."} />
    </form>
  );
}

export function ConnectCalendar() {
  const [result, submit, busy] = useActionState(connectCalendar, null);
  return (
    <form action={submit} className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <input name="name" maxLength={40} aria-label="A name for the calendar" placeholder="Name it, such as Work" className="field max-w-[260px] flex-1 text-sm" />
        <Button type="submit" disabled={busy}>
          Use copied link
        </Button>
      </div>
      <Note result={result} busy={busy && "Reading your calendar…"} />
    </form>
  );
}

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="flex flex-col gap-1.5 text-xs text-mut">
    {label}
    {children}
  </label>
);

export function SettingsForm({ settings: s, connected }: { settings: Settings; connected: SourceId[] }) {
  const [result, submit, busy] = useActionState(saveSettings, null);
  return (
    // The key puts the saved values back in the boxes after each save.
    <form key={JSON.stringify(s)} action={submit} className="flex flex-1 flex-col gap-3">
      <div className="grid grid-cols-4 gap-3 max-shell:grid-cols-2 max-phone:grid-cols-1">
        <Field label="Distance">
          <select name="units" defaultValue={s.units} className="field text-sm">
            <option value="km">Kilometres and kg</option>
            <option value="mi">Miles and lb</option>
          </select>
        </Field>
        <Field label="Sleep goal, hours">
          <input name="sleepGoal" type="number" step="0.25" min={4} max={12} defaultValue={s.sleepGoalMin / 60} className="field text-sm" />
        </Field>
        <Field label="Water goal, litres">
          <input name="waterGoal" type="number" step="0.1" min={0.5} max={8} defaultValue={s.waterGoalMl / 1000} className="field text-sm" />
        </Field>
        <Field label="Protein goal, grams">
          <input name="proteinGoal" type="number" min={10} max={400} defaultValue={s.proteinGoalG} className="field text-sm" />
        </Field>
        <Field label="Training for">
          <input name="goalName" maxLength={40} placeholder="Half marathon" defaultValue={s.goalName} className="field text-sm" />
        </Field>
        <Field label="Date of the event">
          <input name="goalDate" type="date" defaultValue={s.goalDate} className="field text-sm" />
        </Field>
        <Field label="Weeks in the plan">
          <input name="planWeeks" type="number" min={1} max={52} defaultValue={s.planWeeks} className="field text-sm" />
        </Field>
        <Field label="Highest heart rate">
          <input name="maxHr" type="number" min={120} max={230} placeholder="From your workouts" defaultValue={s.maxHr ?? ""} className="field text-sm" />
        </Field>
        {[0, 1, 2, 3].map((i) => (
          <Field key={i} label={`Supplement ${i + 1}`}>
            <input name={`supplement${i}`} maxLength={24} defaultValue={s.supplements[i] ?? ""} className="field text-sm" />
          </Field>
        ))}
        {connected.length > 1 && (
          <Field label="When two devices disagree, trust">
            <select name="mainSource" defaultValue={s.mainSource} className="field text-sm">
              <option value="">The first one connected</option>
              {connected.map((id) => (
                <option key={id} value={id}>
                  {sources[id].name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      {connected.length <= 1 && <input type="hidden" name="mainSource" value={s.mainSource} />}
      <div className="mt-auto flex items-center justify-end gap-3">
        <Note result={result} />
        <Button type="submit" disabled={busy}>
          Save settings
        </Button>
      </div>
    </form>
  );
}
