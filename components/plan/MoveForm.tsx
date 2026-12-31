"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/(dash)/calendar/actions";
import { Button } from "@/components/ui/Button";

type Props = { action: (state: FormState, form: FormData) => Promise<FormState>; id: string; date: string; name: string; min?: string; max?: string };

/** Puts a session on another day. Give it a key with the date, so it closes once moved. */
export function MoveForm({ action, id, date, name, min, max }: Props) {
  const [state, submit, busy] = useActionState(action, { error: null, saved: 0 });
  return (
    <details>
      <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-lg text-[13px] text-mut underline underline-offset-4 hover:text-ink">
        Move<span className="sr-only"> {name}</span>
      </summary>
      <form action={submit} className="flex flex-wrap gap-1.5 pb-2">
        <input type="hidden" name="id" value={id} />
        <input name="date" type="date" required aria-label={`New day for ${name}`} defaultValue={date} min={min} max={max} className="field w-auto! flex-1" />
        <Button type="submit" variant="ghost" disabled={busy}>
          Move here
        </Button>
        <p role="status" className="w-full text-[13px] text-amber empty:hidden">
          {state.error}
        </p>
      </form>
    </details>
  );
}
