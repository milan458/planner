"use client";

import { useActionState, useEffect, useRef } from "react";
import { askAssistant, moveDraftSession } from "@/app/(dash)/plan/actions";
import { Button } from "@/components/ui/Button";
import { MoveForm } from "./MoveForm";

export const MoveDraft = (props: { id: string; date: string; name: string; min: string; max: string }) => <MoveForm action={moveDraftSession} {...props} />;

export function AskForm({ name }: { name: string }) {
  const [state, submit, busy] = useActionState(askAssistant, { error: null, saved: 0 });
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
      <textarea name="request" required maxLength={1000} rows={3} aria-label="What to change" placeholder="I am away from January 11 to 15, with no gym" className="field rounded-2xl! py-2.5!" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className={`flex-1 text-[13px] ${busy ? "text-mut" : "text-amber"}`}>
          {busy ? "Thinking. This can take a minute or two." : state.error}
        </p>
        <Button type="submit" disabled={busy}>
          Ask {name}
        </Button>
      </div>
    </form>
  );
}
