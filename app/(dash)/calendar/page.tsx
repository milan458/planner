import type { Metadata } from "next";
import Link from "next/link";
import { LiftForm, MoveSession, PlanForm, RemoveButton, SetForm } from "@/components/calendar/Forms";
import { LineChart } from "@/components/charts/LineChart";
import { RouteMap } from "@/components/routes/RouteMap";
import { Screen } from "@/components/shell/Screen";
import { Arrow } from "@/components/ui/Arrow";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Gap } from "@/components/ui/Gap";
import { span4, span8 } from "@/components/ui/spans";
import { clash, eventTime, readCalendars, readEvents } from "@/lib/calendars";
import { readPlan, readSets } from "@/lib/data/plan";
import { readRoute } from "@/lib/data/routes";
import { addMonths, clock, hourOf, isDate, longDate, monthDay, monthName, monthStart } from "@/lib/date";
import { distance, hm, weight, weightUnit } from "@/lib/format";
import { dataset, load } from "@/lib/server";
import { lastSets } from "@/lib/plans/store";
import { aim } from "@/lib/plans/strength";
import { calendarView, dayItems, monthSpan, type CellItem } from "@/lib/views/calendar";
import { paceSegments, runStats } from "@/lib/views/route";

export const metadata: Metadata = { title: "Calendar" };

const tones: Record<CellItem["state"], string> = {
  done: "bg-blue/30 text-ink",
  planned: "border border-dashed border-white/35 text-ink",
  missed: "border border-dashed border-white/20 text-mut",
  yours: "bg-white/15 text-ink",
};
const marks: Record<CellItem["state"], string> = { done: "bg-blue", planned: "border border-white/60", missed: "border border-white/30", yours: "bg-white/70" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { day } = await searchParams;
  const { db, settings, now } = load();
  const { units } = settings;
  const data = dataset();
  const picked = day && isDate(day) ? day : now.date;
  const month = monthStart(picked);
  const { from, to } = monthSpan(month);
  const plan = readPlan(db, from, to, data.workouts);
  const own = readEvents(db, from, to);
  const mine = own.filter((e) => e.date === picked);
  const v = calendarView(data, plan, month, units, own);
  const weeks = Array.from({ length: v.cells.length / 7 }, (_, i) => v.cells.slice(i * 7, i * 7 + 7));

  const done = data.workouts.filter((w) => w.date === picked);
  const open = plan.filter((p) => p.date === picked && !p.workoutId);
  const missed = dayItems(picked, now.date, [], plan, units).some((i) => i.state === "missed");
  const route = done.flatMap((w) => (w.hasRoute ? [{ w, points: readRoute(db, w) }] : [])).find((r) => r.points.length > 1);
  const sets = readSets(db, picked);
  // What the plan asks for, until it is logged.
  const lifts = plan.filter((p) => p.date === picked).flatMap((p) => p.exercises ?? []);
  const last = lastSets(db, lifts.map((e) => e.name), picked);
  const logged = new Set(sets.map((s) => s.exercise.toLowerCase()));
  const strengthDay = lifts.length > 0 || sets.length > 0 || done.some((w) => w.type === "strength") || open.some((p) => p.type === "strength");
  const hasOwn = readCalendars(db).length > 0;
  const { thisMonth, lastMonth, lastName } = v.distance;
  const length = Math.max(thisMonth.length, lastMonth.length, 28);
  const pad = (list: number[]) => Array.from({ length }, (_, i) => list[i] ?? null);

  return (
    <Screen {...v.headline}>
      <Card label="Month" className={`${span8} row-span-2`}>
        <nav aria-label="Month" className="flex items-center gap-1.5">
          <h3 className="num flex-1 text-[22px]">
            {monthName(month)} {month.slice(0, 4)}
          </h3>
          <Arrow back href={`/calendar?day=${addMonths(month, -1)}`} name="Previous month" />
          <Arrow href={`/calendar?day=${addMonths(month, 1)}`} name="Next month" />
          <Link href="/calendar" scroll={false} className="flex min-h-11 items-center rounded-full border border-line px-4 font-medium hover:bg-white/8">
            Today
          </Link>
        </nav>
        <table className="w-full flex-1 table-fixed border-separate border-spacing-1.5 max-phone:border-spacing-0.5">
          <thead>
            <tr className="text-xs text-mut">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <th key={d} scope="col" className="font-normal">
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week[0]!.date}>
                {week.map((c) => (
                  <td key={c.date} className="h-[84px] p-0 align-top max-phone:h-[52px]">
                    <Link
                      href={`/calendar?day=${c.date}`}
                      scroll={false}
                      aria-current={c.date === picked ? "date" : undefined}
                      className={`flex h-full min-h-11 flex-col gap-1 rounded-xl border p-1.5 -outline-offset-2 transition-colors hover:bg-white/8 aria-[current]:border-cream ${c.date === now.date ? "border-white/30 bg-white/8" : "border-transparent bg-white/4"} max-phone:items-center`}
                    >
                      <span className={`text-xs tabular-nums ${c.inMonth ? "" : "text-mut"} ${c.date === now.date ? "font-semibold text-cream" : ""}`}>
                        <span aria-hidden="true">{Number(c.date.slice(8))}</span>
                        <span className="sr-only">
                          {longDate(c.date)}
                          {c.date === now.date ? ", today" : ""}
                        </span>
                      </span>
                      {c.items.slice(0, 2).map((item) => (
                        <span key={item.key} className={`flex items-center justify-between gap-1 rounded-md px-1.5 py-px text-[11px] leading-4 max-phone:sr-only ${tones[item.state]}`}>
                          <span className="truncate">{item.name}</span>
                          <span className="sr-only">
                            , {item.state === "yours" ? "your calendar" : item.state}, {item.size}
                          </span>
                        </span>
                      ))}
                      {c.items.length > 2 && <span className="text-[11px] text-mut max-phone:sr-only">+{c.items.length - 2} more</span>}
                      <span aria-hidden="true" className="hidden gap-1 max-phone:flex">
                        {c.items.slice(0, 3).map((item) => (
                          <i key={item.key} className={`size-2 rounded-full ${marks[item.state]}`} />
                        ))}
                      </span>
                    </Link>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p aria-hidden="true" className="flex gap-4 text-xs text-mut">
          <span className="flex items-center gap-1.5">
            <i className="size-2.5 rounded-sm bg-blue" /> Done
          </span>
          <span className="flex items-center gap-1.5">
            <i className="size-2.5 rounded-sm border border-dashed border-white/60" /> Planned
          </span>
          {hasOwn && (
            <span className="flex items-center gap-1.5">
              <i className="size-2.5 rounded-sm bg-white/70" /> Your calendar
            </span>
          )}
        </p>
          <div className="flex flex-wrap items-center gap-x-4">
            {!hasOwn && (
              <Link href="/sources#calendars" className="inline-flex min-h-11 items-center text-[13px] underline underline-offset-4">
                Show my own calendar here
              </Link>
            )}
            <a href="/api/plan-file" download="dayline-plan.ics" className="inline-flex min-h-11 items-center text-[13px] underline underline-offset-4">
              Save my plan as a calendar file
            </a>
          </div>
        </div>
      </Card>

      <Card label={longDate(picked)} className={`${span4} max-wide:col-span-12! max-phone:col-span-1!`}>
        {done.length + open.length === 0 && <p className="text-mut">{picked < now.date ? "Nothing recorded this day." : "Nothing planned. Add a session below."}</p>}
        {done.map((w) => (
          <section key={w.id} className="flex flex-col gap-2.5">
            <div>
              <h3 className="num text-[22px]">{w.name}</h3>
              <p className="text-[13px] text-mut">Done at {clock(hourOf(w.start))}</p>
            </div>
            {route?.w.id === w.id && <RouteMap key={w.id} segments={paceSegments(route.points).segments} label={`Map of ${w.name}`} className="h-[190px]" />}
            <div className="flex flex-wrap gap-1.5">
              {runStats(w, units).filter((s) => !s.label.startsWith("Highest")).map((s) => (
                <Chip key={s.label}>
                  <b>{s.value}</b> {s.label === "Climb" ? `${s.unit} climb` : (s.unit ?? s.label.toLowerCase())}
                </Chip>
              ))}
            </div>
          </section>
        ))}
        {open.map((p) => (
          <section key={p.id} className="flex items-start justify-between gap-2">
            <div>
              <h3 className="num text-[22px]">{p.title}</h3>
              <p className="text-[13px] text-mut">
                {[p.kind === "event" ? (p.time == null ? "All day" : clock(p.time)) : missed ? "Not done" : p.time == null ? "Planned" : `Planned for ${clock(p.time)}`, p.distanceM ? `${distance(p.distanceM, units)} ${units}` : null, p.durationS ? hm(p.durationS / 60) : null].filter(Boolean).join(" · ")}
              </p>
              {p.note && <p className="mt-1 text-[13px]">{p.note}</p>}
              {picked >= now.date && clash(mine, p) && <p className="mt-1 text-[13px] text-amber">{clash(mine, p)}</p>}
              <MoveSession key={p.date} id={p.id} date={p.date} name={p.title} />
            </div>
            <RemoveButton kind="session" id={p.id} name={p.title} />
          </section>
        ))}
        {mine.length > 0 && (
          <section aria-label="Your calendar" className="border-t border-line pt-2.5">
            <h3 className="pb-1 text-xs text-mut">Your calendar</h3>
            <ul>
              {mine.map((e, i) => (
                <li key={i} className="flex justify-between gap-3 py-1">
                  <span className="min-w-0 break-words">{e.title}</span>
                  <span className="shrink-0 text-mut">{eventTime(e)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {strengthDay && (
          <section aria-label="Strength sets" className="flex flex-col gap-1 border-t border-line pt-2.5">
            {sets.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-2">
                <span>{s.exercise}</span>
                <span className="ml-auto text-mut tabular-nums">
                  {s.sets} × {s.reps} · {s.weightKg ? `${weight(s.weightKg, units)} ${weightUnit(units)}` : "body weight"}
                </span>
                <RemoveButton kind="set" id={s.id} name={s.exercise} />
              </div>
            ))}
            {lifts.filter((e) => !logged.has(e.name.toLowerCase())).map((e) => {
              const a = aim(e, last.get(e.name), picked, units);
              return (
                <details key={e.name} className="group border-b border-line pb-1">
                  <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg">
                    <span className="font-medium">{e.name.replace(", seconds", "")}</span>
                    <span className="ml-auto text-right text-mut tabular-nums">
                      {e.sets} × {a.reps}
                      {e.name.includes("seconds") ? " s" : ""}
                      {a.weightKg ? ` · ${weight(a.weightKg, units)} ${weightUnit(units)}` : ""}
                    </span>
                    <i aria-hidden="true" className="px-2 text-xl text-mut not-italic transition-transform group-open:rotate-45">+</i>
                  </summary>
                  <p className="pb-2 text-[13px] text-mut">{a.why}</p>
                  <LiftForm date={picked} units={units} name={e.name} sets={e.sets} reps={a.reps} weightKg={a.weightKg} />
                </details>
              );
            })}
            <SetForm key={picked} date={picked} units={units} />
          </section>
        )}
        {picked >= now.date && (
          <details className="group mt-auto border-t border-line pt-2" open={done.length + open.length === 0}>
            <summary className="flex min-h-11 cursor-pointer items-center justify-between rounded-lg font-medium">Plan a session <i aria-hidden="true" className="px-2 text-xl font-normal text-mut not-italic transition-transform group-open:rotate-45">+</i></summary>
            <PlanForm key={picked} date={picked} units={units} />
          </details>
        )}
      </Card>

      <Card label="Month distance" note={v.runAhead ? `${distance(v.runAhead, units)} ${units} still planned` : undefined} className={`${span4} max-wide:col-span-12! min-h-[230px] max-phone:col-span-1!`}>
        <p className="text-mut">
          <span className="num text-[30px] text-ink">{v.hasRuns ? distance(v.run, units) : "–"}</span> {units} run{v.ride ? `, ${distance(v.ride, units)} ${units} ridden` : ""}
        </p>
        {v.hasRuns && (thisMonth.length > 1 || lastMonth.length > 1) ? (
          <LineChart
            min={0}
            label={`Distance run so far this month: ${distance(v.run, units)} ${units}.${lastMonth.length ? ` ${lastName} ended on ${lastMonth.at(-1)!.toFixed(0)} ${units}.` : ""}`}
            series={[
              { name: lastName, color: "rgba(255,255,255,.35)", values: pad(lastMonth) },
              { name: "This month", color: "var(--blue)", values: pad(thisMonth), fill: true },
            ]}
            tips={Array.from({ length }, (_, i) => ({
              x: i / (length - 1),
              text: `Day ${i + 1} · ${thisMonth[i] == null ? "" : `${thisMonth[i]!.toFixed(1)} ${units}`}${lastMonth[i] == null ? "" : `${thisMonth[i] == null ? "" : ", "}${lastName} ${lastMonth[i]!.toFixed(1)}`}`,
            }))}
            xLabels={[{ x: 0, text: monthDay(month) }, { x: 1, text: `${length}` }]}
          />
        ) : (
          <Gap>No runs in {monthName(month)} yet.</Gap>
        )}
        {v.hasRuns && lastMonth.length > 0 && (
          <p aria-hidden="true" className="flex gap-4 text-xs text-mut">
            <span className="flex items-center gap-1.5">
              <i className="h-0.5 w-3.5 bg-blue" /> {monthName(month)}
            </span>
            <span className="flex items-center gap-1.5">
              <i className="h-0.5 w-3.5 bg-white/40" /> {lastName}
            </span>
          </p>
        )}
      </Card>
    </Screen>
  );
}

