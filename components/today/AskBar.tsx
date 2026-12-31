"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef } from "react";
import { askHome, type AskState } from "@/app/(dash)/today/actions";
import { Button } from "@/components/ui/Button";
import { span12 } from "@/components/ui/spans";

const start: AskState = { asked: "", error: null, answer: null, count: 0 };

/** One box for adding to the Calendar and asking about the data. */
export function AskBar({ helper }: { helper: { name: string; goes: string | null } | null }) {
  const [state, submit, busy] = useActionState(askHome, start);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.answer) form.current?.reset();
  }, [state]);

  if (!helper)
    return (
      <p className={`${span12} px-1 text-[13px] text-mut`}>
        Add events or ask about your data in your own words.{" "}
        <Link href="/sources#assistant" className="inline-flex min-h-11 items-center text-ink underline underline-offset-4">
          Connect an assistant
        </Link>
      </p>
    );

  const { answer, error } = state;
  return (
    <section aria-label="Ask or add" className={`${span12} flex flex-col gap-1.5`}>
      <form
        ref={form}
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          startTransition(() => submit(data));
        }}
      >
        <input name="request" required maxLength={500} autoComplete="off" aria-label="Add an event or ask a question" aria-describedby="ask-note" placeholder="Yoga on Thursday at 6 pm, or: how did I sleep last week?" className="field flex-1 text-sm" />
        <Button type="submit" disabled={busy}>
          Ask
        </Button>
      </form>
      <p id="ask-note" className="px-3.5 text-xs text-mut">
        {helper.goes ? `Sends what you write and what is planned for the next 30 days to ${helper.goes}. Never your health readings.` : "Stays on this computer."}
      </p>
      <div role="status" className="rounded-card border border-line bg-panel p-[18px] empty:hidden">
        {busy ? (
          <p className="text-mut">Working on it. This can take a few seconds.</p>
        ) : error ? (
          <p className="text-amber">{error}</p>
        ) : (
          answer && (
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                {state.asked && <p className="pb-1 text-[13px] text-mut">{state.asked}</p>}
                <ul>
                  {answer.lines.map((l, i) => (
                    <li key={i}>
                      {l.href ? (
                        <Link href={l.href} className="inline-flex min-h-11 items-center underline decoration-white/35 underline-offset-4 hover:decoration-ink">
                          {l.text}
                        </Link>
                      ) : (
                        <span className="inline-block max-w-[80ch] py-1.5">{l.text}</span>
                      )}
                    </li>
                  ))}
                </ul>
                {answer.warn.map((w) => (
                  <p key={w} className="py-1 text-[13px] text-amber">
                    {w}
                  </p>
                ))}
              </div>
              {answer.undo && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    const f = new FormData();
                    f.set("undo", JSON.stringify(answer.undo));
                    startTransition(() => submit(f));
                  }}
                >
                  Undo
                </Button>
              )}
            </div>
          )
        )}
      </div>
    </section>
  );
}
