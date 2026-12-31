import type { Metadata } from "next";
import Link from "next/link";
import { Bars } from "@/components/charts/Bars";
import { Screen } from "@/components/shell/Screen";
import { Arrow } from "@/components/ui/Arrow";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Gap } from "@/components/ui/Gap";
import { span12, span4, span8 } from "@/components/ui/spans";
import { readCheckins } from "@/lib/data/checkin";
import { readPlan } from "@/lib/data/plan";
import { addDays, isDate } from "@/lib/date";
import { dataset, load } from "@/lib/server";
import { defaultWeek, mondayOf, reviewView } from "@/lib/views/review";

export const metadata: Metadata = { title: "Weekly review" };

const marks = { good: "bg-mint", watch: "bg-amber", plain: "bg-white/40" };
const words = { good: "Good: ", watch: "Worth a look: ", plain: "" };

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week } = await searchParams;
  const { db, settings, now } = load();
  const usable = isDate(week) && week <= now.date && week >= addDays(now.date, -400);
  const monday = usable ? mondayOf(week) : defaultWeek(now.date);
  const sunday = addDays(monday, 6);
  const data = dataset();
  const v = reviewView({
    data, settings, today: now.date, monday,
    plan: readPlan(db, monday, addDays(now.date, 7), data.workouts).filter((p) => p.kind !== "event"),
    checkins: readCheckins(db, monday, sunday < now.date ? sunday : now.date),
  });
  const link = (date: string | null) => date && `/review?week=${date}`;

  return (
    <Screen {...v.headline}>
      <nav aria-label="Week" className={`${span12} flex items-center gap-2`}>
        <Arrow back href={link(v.earlier)} name="Week before" />
        <p className="num min-w-[150px] text-center text-lg">{v.span}</p>
        <Arrow href={link(v.later)} name="Week after" />
        {!v.latest && (
          <Link href="/review" scroll={false} className="flex min-h-11 items-center rounded-full border border-line px-4 font-medium hover:bg-white/8">
            Latest
          </Link>
        )}
      </nav>

      <Card label="What stood out" className={`${v.latest ? span8 : span12} max-wide:col-span-12! max-phone:col-span-1!`}>
        {v.notes.length ? (
          <ul className="flex flex-1 flex-col justify-center gap-3">
            {v.notes.map((n) => (
              <li key={n.text} className="flex items-baseline gap-3 text-[15px]">
                <i aria-hidden="true" className={`size-2 flex-none -translate-y-px rounded-full ${marks[n.tone]}`} />
                <span>
                  <span className="sr-only">{words[n.tone]}</span>
                  {n.text}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Gap>{v.any ? "It takes at least 3 days of readings to say something." : "Nothing recorded this week."}</Gap>
        )}
      </Card>

      {v.latest && (
        <Card label="One thing to try" note="Suggestion" className={`${span4} max-wide:col-span-12! min-h-[200px] max-phone:col-span-1!`}>
          {v.focus ? (
            <>
              <p className="num text-[28px]">{v.focus.title}</p>
              <p className="text-mut">{v.focus.why}</p>
            </>
          ) : (
            <Gap>A suggestion needs a few days of data first.</Gap>
          )}
        </Card>
      )}

      <Card label="Day by day" note="Readiness is an estimate" className={span8}>
        <table className="w-full flex-1 text-left">
          <thead className="text-xs text-mut">
            <tr>
              <th scope="col" className="w-[22%] pb-1 max-phone:w-auto font-normal">Day</th>
              <th scope="col" className="w-[18%] pr-3 pb-1 max-phone:w-auto font-normal">Readiness</th>
              <th scope="col" className="w-[18%] pr-3 pb-1 max-phone:w-auto font-normal">Sleep</th>
              <th scope="col" className="pb-1 font-normal">Training</th>
            </tr>
          </thead>
          <tbody>
            {v.table.map((d) => (
              <tr key={d.date} className={`h-10 border-t border-line ${d.ahead ? "text-mut" : ""}`}>
                <th scope="row" className="pr-3 font-medium">
                  {d.day} <span className="font-normal text-mut max-phone:sr-only">{d.short}</span>
                </th>
                <td className="pr-3 whitespace-nowrap tabular-nums">{d.readiness ?? <span className="text-mut">–</span>}</td>
                <td className="pr-3 whitespace-nowrap tabular-nums">{d.sleep ?? <span className="text-mut">–</span>}</td>
                <td className="py-1.5">
                  {d.training.length ? (
                    d.training.map((t) => (
                      <span key={t.id} className="mr-3 inline-block">
                        {t.name} <span className="text-mut tabular-nums">{t.size}</span>
                      </span>
                    ))
                  ) : (
                    <span className="text-mut">–</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card label="Against your usual" note="4 weeks before" className={`${span4} max-wide:col-span-12! max-phone:col-span-1!`}>
        {v.body.some((b) => b.now) ? (
          <table className="w-full flex-1 text-left">
            <thead className="text-xs text-mut">
              <tr>
                <th scope="col" className="font-normal">Average</th>
                <th scope="col" className="text-right font-normal">Week</th>
                <th scope="col" className="text-right font-normal">Usual</th>
                <th scope="col" className="text-right font-normal">Change</th>
              </tr>
            </thead>
            <tbody>
              {v.body.map((b) => (
                <tr key={b.key} className="border-t border-line">
                  <th scope="row" className="py-2 font-medium">{b.label}</th>
                  <td className="text-right font-semibold tabular-nums">{b.now ?? "–"}</td>
                  <td className="text-right text-mut tabular-nums">{b.usual ?? "–"}</td>
                  <td className="text-right text-mut tabular-nums">{b.change ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Gap>An average needs at least 3 readings in the week.</Gap>
        )}
      </Card>

      <Card label="Training" note={v.training.usual} className={`${span4} min-h-[270px]`}>
        {v.training.any ? (
          <>
            <div>
              <p className="text-mut">
                <span className="num text-[30px] text-ink">{v.training.total}</span> in {v.training.count}
              </p>
              {v.training.run && <p className="text-[13px] text-mut">{v.training.run}</p>}
            </div>
            <Bars tone="blue" className="min-h-[120px] flex-1" data={v.training.bars} label={`Training time each day. ${v.training.bars.map((b) => b.tip).join(", ")}.`} />
          </>
        ) : (
          <Gap>No workouts this week.</Gap>
        )}
      </Card>

      <Card label="Planned sessions" note={v.due ? `${v.done} of ${v.due} done` : undefined} noteTone={v.due && v.done === v.due ? "good" : "mut"} className={`${span4} min-h-[270px]`}>
        {v.sessions.length ? (
          <ul className="flex flex-1 flex-col text-[13px]">
            {v.sessions.map((s) => (
              <li key={s.id} className="flex flex-1 items-center gap-3 border-t border-line py-1.5 first:border-0">
                <span className="w-8 text-mut">{s.day}</span>
                <span className="min-w-0 flex-1">
                  {s.title} <span className="text-mut">{s.size}</span>
                </span>
                <span className={s.state === "done" ? "text-mint" : s.state === "missed" ? "text-amber" : "text-mut"}>{{ done: "Done", missed: "Not done", planned: "To do" }[s.state]}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Gap>Nothing was planned this week.</Gap>
        )}
      </Card>

      <Card label="Check-ins" note={v.habits ? `${v.habits.days} of 7 days logged` : undefined} className={`${span4} max-wide:col-span-12! min-h-[270px] max-phone:col-span-1!`}>
        {v.habits ? (
          <table className="w-full flex-1 text-left">
            <thead className="text-xs text-mut">
              <tr>
                <th scope="col" className="font-normal">Average</th>
                <th scope="col" className="text-right font-normal">A day</th>
                <th scope="col" className="text-right font-normal">Goal met</th>
              </tr>
            </thead>
            <tbody>
              {v.habits.rows.map((h) => (
                <tr key={h.label} className="border-t border-line">
                  <th scope="row" className="font-medium">{h.label}</th>
                  <td className="text-right font-semibold tabular-nums">{h.value}</td>
                  <td className="text-right text-mut tabular-nums">{h.met == null ? "–" : `${h.met} of ${v.habits!.days}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Gap>No check-ins this week.</Gap>
        )}
        <ButtonLink variant="ghost" href={monday === mondayOf(now.date) ? "/check-in" : `/check-in?day=${sunday}`} className="self-start">
          {v.habits?.days === 7 ? "See the days" : "Fill in a day"}
        </ButtonLink>
      </Card>

      {v.latest && (
        <Card label="Coming up" note="Next 7 days" className={span12}>
          {v.ahead.length ? (
            <ul className="grid grid-cols-6 gap-2 max-wide:grid-cols-3 max-phone:grid-cols-1">
              {v.ahead.map((s) => (
                <li key={s.id} className="rounded-[14px] bg-white/4 px-3 py-2 text-[13px]">
                  <span className="block text-xs text-mut">{s.day}</span>
                  <b className="font-medium">{s.title}</b> <span className="text-mut">{s.size}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Gap>Nothing planned yet. Add sessions on the Calendar.</Gap>
          )}
        </Card>
      )}
    </Screen>
  );
}
