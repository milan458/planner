import type { Metadata } from "next";
import Link from "next/link";
import { Bars } from "@/components/charts/Bars";
import { AskForm, MoveDraft } from "@/components/plan/DraftForms";
import { PlanMaker } from "@/components/plan/PlanMaker";
import { Screen } from "@/components/shell/Screen";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { span12, span4, span8 } from "@/components/ui/spans";
import { assistants } from "@/lib/assistant";
import { readAssistant } from "@/lib/assistant/run";
import type { Exercise } from "@/lib/data/types";
import { readPlan } from "@/lib/data/plan";
import { addDays, longDate, monthDay, shortDate } from "@/lib/date";
import { distance, weight, weightUnit } from "@/lib/format";
import { reasonsToEase, startingPoint } from "@/lib/plans";
import { planQuestion } from "@/lib/plans/ask";
import { activePlan, byHand, lastSets, readDraft, type ActivePlan } from "@/lib/plans/store";
import { aim } from "@/lib/plans/strength";
import { goals, type Draft, type Goal } from "@/lib/plans/types";
import { dataset, load } from "@/lib/server";
import { activeView, draftView, planName, sessionSize, weekSize } from "@/lib/views/plan";
import { acceptPlan, changePlan, discardPlan, removeDraftSession, stopPlan, undoDraft } from "./actions";

export const metadata: Metadata = { title: "Plan" };
// An assistant can take a few minutes to answer.
export const maxDuration = 300;

const wide4 = `${span4} max-wide:col-span-12! max-phone:col-span-1!`;
const lifts = (list: Exercise[]) => list.map((e) => `${e.name.replace(", seconds", "")} ${e.sets} × ${e.low} to ${e.high}${e.name.includes("seconds") ? " s" : ""}`).join(", ");
const Limits = () => <p className="text-xs text-mut">A general plan from standard training rules, not medical advice. If something hurts or you have a health condition, ask a doctor or physiotherapist first.</p>;

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const again = (await searchParams).new != null;
  const { db, now } = load();
  const draft = readDraft(db);
  if (draft) return <Preview draft={draft} />;
  const plan = activePlan(db, now.date);
  return plan && !again ? <Active plan={plan} /> : <Make old={plan} />;
}

function Make({ old }: { old: ActivePlan | null }) {
  const { settings, now } = load();
  const { units } = settings;
  const s = startingPoint(dataset());
  const show = (m: number | null) => (m == null ? "" : distance(m, units));
  const known = (Object.keys(goals) as Goal[]).find((g) => goals[g].name.toLowerCase() === settings.goalName.trim().toLowerCase());
  const race = settings.goalDate > now.date;
  return (
    <Screen verdict="Make a plan." fact={old ? "It replaces the one you have now." : "Runs, strength, or both."}>
      <Card label="Your week" className={span8}>
        <PlanMaker
          units={units} today={now.date} week={show(s.weekM)} long={show(s.longM)} goal={race && known ? known : "fitness"} raceDate={race ? settings.goalDate : ""}
          from={s.weekM != null ? "Filled in from your last 4 weeks of runs. Change them if they look wrong." : null}
        />
      </Card>
      <Card label="How it works" className={wide4}>
        <ul className="flex list-disc flex-col gap-2 pl-4 text-[13px] marker:text-mut">
          <li>You see the whole plan first, and can move or remove any session.</li>
          <li>Running grows by at most 7% a week from what you run now. Every fourth week is easier.</li>
          <li>Most runs are easy, with one or two harder ones. Before a race, the last weeks get lighter.</li>
          <li>For strength, you log your sets on the Calendar and the next weights follow from them.</li>
          <li>After missed sessions or poor sleep, Dayline offers an easier week. You decide.</li>
        </ul>
        <div className="mt-auto flex flex-col gap-3">
          <Limits />
          {old && (
            <ButtonLink href="/plan" variant="ghost">
              Keep my plan
            </ButtonLink>
          )}
        </div>
      </Card>
    </Screen>
  );
}

function Preview({ draft }: { draft: Draft }) {
  const { db, settings, now } = load();
  const { units } = settings;
  const v = draftView(draft, units);
  const own = byHand(db, draft, now.date);
  const config = readAssistant();
  const helper = config && assistants[config.id];
  const passed = !draft.changes && draft.start <= now.date;
  return (
    <Screen {...v.headline}>
      {draft.answers.runs && (
        <Card label="Running each week" note={`${v.first} to ${v.biggest}`} className={`${span8} min-h-[260px]`}>
          <Bars tone="blue" className="flex-1" data={v.bars} label={`Planned running for ${v.weeks.length} weeks. It starts at ${v.first} and the biggest week is ${v.biggest}. The longest run is ${v.longest}.`} />
          <p className="text-xs text-mut">Longest run {v.longest}. Times and heart rates are estimates from your recent runs.</p>
        </Card>
      )}
      <Card label={planName(draft.answers)} className={draft.answers.runs ? wide4 : span12}>
        <p>
          <span className="num text-[22px]">
            {monthDay(draft.start)} to {monthDay(draft.end)}
          </span>
          <br />
          <span className="text-mut">{v.summary}</span>
        </p>
        {[...draft.warnings, ...(passed ? ["Part of this plan is already in the past. Only what is ahead goes on your Calendar."] : [])].map((w) => (
          <p key={w} className="text-[13px] text-amber">
            {w}
          </p>
        ))}
        <form action={acceptPlan} className="mt-auto flex flex-col gap-2">
          {own > 0 && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[13px]">
              <input type="checkbox" name="replace" className="size-5 flex-none accent-cream" />
              {own === 1 ? "Remove the session" : `Remove the ${own} sessions`} you added by hand in these weeks
            </label>
          )}
          <Button type="submit">Use this plan</Button>
        </form>
        <div className="flex gap-2 *:flex-1">
          {draft.before && (
            <form action={undoDraft} className="flex *:flex-1">
              <Button type="submit" variant="ghost">
                Undo
              </Button>
            </form>
          )}
          <form action={discardPlan} className="flex *:flex-1">
            <Button type="submit" variant="ghost">
              {draft.changes ? "Leave it as it was" : "Start over"}
            </Button>
          </form>
        </div>
      </Card>

      <Card label="Change it in your own words" note={helper ? helper.name : "Optional"} className={span12}>
        {draft.talk && (
          <div role="status" className="flex max-w-[80ch] flex-col gap-1.5">
            <p className="text-[13px] text-mut">You asked: {draft.talk.asked}</p>
            <p>{draft.talk.reply}</p>
            {draft.talk.refused.map((r) => (
              <p key={r} className="text-[13px] text-amber">
                Not done: {r}
              </p>
            ))}
          </div>
        )}
        {helper ? (
          <>
            <AskForm name={config.id === "local" || config.id === "other" ? "the assistant" : helper.name} />
            <details className="text-[13px]">
              <summary className="inline-flex min-h-11 cursor-pointer items-center text-mut underline underline-offset-4 hover:text-ink">What is sent{helper.away ? ` to ${helper.goes}` : ", inside this computer"}</summary>
              <p className="pb-2">Only the text below. Not your name, and none of your health readings.</p>
              <pre tabIndex={0} aria-label="The text that is sent" className="max-h-[260px] overflow-auto rounded-2xl border border-line p-3 text-xs whitespace-pre-wrap text-mut">
                {planQuestion(draft, now.date, "(what you write above)").text}
              </pre>
            </details>
          </>
        ) : (
          <p className="text-[13px] text-mut">
            You can move or remove sessions below without this. To ask for changes in plain words, connect Claude, Codex, Gemini or a model on this computer on the{" "}
            <Link href="/sources#assistant" className="text-ink underline underline-offset-4">
              Sources screen
            </Link>
            .
          </p>
        )}
      </Card>

      <Card label="Week by week" className={span12}>
        {v.weeks.map((w, i) => (
          <details key={w.monday} open={i === 0} className="group border-t border-line first-of-type:border-0">
            <summary className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg">
              <h3 className="font-medium">Week {i + 1}</h3>
              <span className="text-mut">{monthDay(w.monday)}</span>
              <span className="ml-auto text-mut tabular-nums">{weekSize(w, units)}</span>
              <i aria-hidden="true" className="px-2 text-xl text-mut not-italic transition-transform group-open:rotate-45">+</i>
            </summary>
            <ul className="flex flex-col pb-2">
              {w.sessions.length === 0 && <li className="py-2 text-[13px] text-mut">Rest week.</li>}
              {w.sessions.map((s) => (
                <li key={`${s.id}-${s.date}`} className="grid grid-cols-[110px_1fr] items-start gap-x-3 border-t border-line/60 pt-3 max-phone:grid-cols-1">
                  <p className="text-mut">
                    {longDate(s.date).slice(0, 3)}, {shortDate(s.date)}
                  </p>
                  <div className="min-w-0 pb-1.5">
                    <p>
                      <b className="font-medium">{s.title}</b> <span className="text-mut">{sessionSize(s, units)}</span>
                    </p>
                    <p className="max-w-[85ch] text-[13px] text-mut">
                      {[s.exercises ? `${lifts(s.exercises)}.` : null, s.note, s.targetHr ? `Around ${s.targetHr} bpm.` : null].filter(Boolean).join(" ")}
                    </p>
                    {s.kind !== "race" && (
                      <div className="flex flex-wrap items-start gap-x-5">
                        <MoveDraft id={s.id} date={s.date} name={`${s.title}, ${shortDate(s.date)}`} min={draft.start} max={draft.end} />
                        <form action={removeDraftSession}>
                          <input type="hidden" name="id" value={s.id} />
                          <button className="min-h-11 rounded-lg text-[13px] text-mut underline underline-offset-4 hover:text-ink">
                            Remove<span className="sr-only"> {`${s.title}, ${shortDate(s.date)}`}</span>
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </details>
        ))}
        <Limits />
      </Card>
    </Screen>
  );
}

const chips = { done: ["Done", "good"], missed: ["Missed", "warn"], today: ["Today", "plain"], planned: ["Planned", "plain"] } as const;

function Active({ plan }: { plan: ActivePlan }) {
  const { db, settings, now } = load();
  const { units } = settings;
  const data = dataset();
  const v = activeView(plan, readPlan(db, plan.start < addDays(now.date, -7) ? plan.start : addDays(now.date, -7), plan.end, data.workouts), data, units);
  const reasons = v.lightened || now.date < plan.start ? [] : reasonsToEase(data, settings, v.missed);
  const last = lastSets(db, v.next?.exercises?.map((e) => e.name) ?? [], v.next?.date ?? now.date);
  return (
    <Screen {...v.headline}>
      {reasons.length > 0 && (
        <Card label="An easier week?" className={span12}>
          <p className="max-w-[75ch]">{reasons.join(" ")} You could make the next 7 days about a quarter lighter, with easy runs only. You see it before anything changes.</p>
          <form action={changePlan}>
            <input type="hidden" name="lighter" value="yes" />
            <Button type="submit">Show me a lighter week</Button>
          </form>
        </Card>
      )}
      <Card label={now.date < plan.start ? "First week" : "This week"} note={!v.run.any ? undefined : now.date < plan.start ? `${v.run.planned} ${units} of running` : `${v.run.done} of ${v.run.planned} ${units} run`} className={span8}>
        <ul className="flex flex-col">
          {v.list.length === 0 && <li className="text-mut">Nothing planned this week.</li>}
          {v.list.map((s) => (
            <li key={s.id} className="border-t border-line first:border-0">
              <Link href={`/calendar?day=${s.date}`} className="grid min-h-14 grid-cols-[100px_1fr_auto] items-center gap-3 rounded-xl py-2 hover:bg-white/5 max-phone:grid-cols-[52px_1fr_auto]">
                <span className="text-mut">
                  <span className="max-phone:hidden">{longDate(s.date).split(",")[0]}</span>
                  <span className="hidden max-phone:inline">{longDate(s.date).slice(0, 3)}</span>
                </span>
                <span className="min-w-0">
                  <b className="font-medium">{s.title}</b> <span className="text-mut">{sessionSize(s, units)}</span>
                </span>
                <Chip tone={chips[s.state][1]}>{chips[s.state][0]}</Chip>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-auto text-xs text-mut">A session counts as done when your watch records the same kind of workout that day. Pick one to see it, move it or log your sets.</p>
      </Card>
      <Card label={planName(plan.answers)} className={wide4}>
        <p>
          <span className="num text-[30px]">{v.due ? `${v.done} of ${v.due}` : "–"}</span>
          <br />
          <span className="text-mut">{v.due ? "sessions done so far" : "No session has come up yet"}</span>
        </p>
        <p className="text-[13px] text-mut">
          {monthDay(plan.start)} to {monthDay(plan.end)}
        </p>
        <div className="mt-auto flex flex-col gap-2">
          <form action={changePlan} className="flex *:flex-1">
            <Button type="submit">Change this plan</Button>
          </form>
          <a href="/api/plan-file" download="dayline-plan.ics" className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-white/6 px-4 font-medium hover:bg-white/10">
            Save as a calendar file
          </a>
          <ButtonLink href="/plan?new" variant="ghost">
            Make a new plan
          </ButtonLink>
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center justify-center text-[13px] text-mut underline underline-offset-4 hover:text-ink">End this plan</summary>
            <form action={stopPlan} className="flex flex-col gap-2">
              <p className="text-[13px]">This takes the sessions still ahead off your Calendar. What you have done stays.</p>
              <Button type="submit" variant="ghost">
                End it now
              </Button>
            </form>
          </details>
        </div>
      </Card>
      {plan.answers.runs && (
        <Card label="Running each week" className={`${v.next ? span8 : span12} min-h-[240px]`}>
          <Bars tone="blue" className="flex-1" data={v.bars} label={`Planned running in each of ${v.total} weeks. This is week ${v.week}, with ${v.run.planned} ${units} planned.`} />
        </Card>
      )}
      {v.next?.exercises && (
        <Card label="Next strength session" note={`${longDate(v.next.date).slice(0, 3)}, ${shortDate(v.next.date)}`} className={plan.answers.runs ? wide4 : span12}>
          <ul className="flex flex-col">
            {v.next.exercises.map((e) => {
              const a = aim(e, last.get(e.name), v.next!.date, units);
              return (
                <li key={e.name} className="border-t border-line py-2 first:border-0">
                  <p className="flex justify-between gap-3">
                    <span>{e.name.replace(", seconds", "")}</span>
                    <span className="text-right text-mut tabular-nums">
                      {e.sets} × {a.reps}
                      {e.name.includes("seconds") ? " s" : ""}
                      {a.weightKg ? ` · ${weight(a.weightKg, units)} ${weightUnit(units)}` : ""}
                    </span>
                  </p>
                  <p className="text-xs text-mut">{a.why}</p>
                </li>
              );
            })}
          </ul>
          <ButtonLink href={`/calendar?day=${v.next.date}`} variant="ghost" className="mt-auto">
            Log it on the Calendar
          </ButtonLink>
        </Card>
      )}
    </Screen>
  );
}
