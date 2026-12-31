import Link from "next/link";
import { Arrow } from "@/components/ui/Arrow";
import { Card } from "@/components/ui/Card";
import { span12 } from "@/components/ui/spans";
import type { Checkin } from "@/lib/data/types";
import { longDate, shortDate } from "@/lib/date";

type Day = { date: string; checkin: Checkin | null };
type Goals = { waterMl: number; proteinG: number; supplements: string[] };
type Props = { days: Day[]; picked: string; today: string; earlier: string | null; later: string | null; goals: Goals };

const href = (date: string, today: string) => (date === today ? "/check-in" : `/check-in?day=${date}`);

/** A week of check-ins. Pick a day to see it or fill it in. */
export function DayStrip({ days, picked, today, earlier, later, goals }: Props) {
  return (
    <Card label="Days" note="Pick a day to fill it in" className={span12}>
      <div className="flex items-center gap-2 max-phone:flex-wrap max-phone:justify-between">
        <Arrow back href={earlier && href(earlier, today)} name="Earlier days" />
        <ol className="grid min-w-0 flex-1 grid-cols-7 gap-2 max-phone:-order-1 max-phone:basis-full max-phone:gap-1">
          {days.map(({ date, checkin: c }) => {
            const mg = c?.cups.reduce((sum, cup) => sum + cup.mg, 0) ?? 0;
            const taken = c ? goals.supplements.filter((_, i) => c.supplements[i]).length : 0;
            const done = c && [c.waterMl >= goals.waterMl, c.proteinG >= goals.proteinG, taken === goals.supplements.length].filter(Boolean).length;
            return (
              <li key={date}>
                <Link
                  href={href(date, today)}
                  scroll={false}
                  aria-current={date === picked ? "date" : undefined}
                  className="flex h-full min-h-[84px] flex-col gap-0.5 rounded-[14px] border border-transparent bg-white/4 px-3 py-2 text-xs -outline-offset-2 hover:bg-white/8 aria-[current]:border-cream max-phone:min-h-14 max-phone:items-center max-phone:px-0"
                >
                  <b className="text-[13px] font-medium">
                    <span aria-hidden="true" className="hidden max-phone:block">{Number(date.slice(8))}</span>
                    <span aria-hidden="true" className="max-phone:hidden">{date === today ? "Today" : `${longDate(date).slice(0, 3)}, ${shortDate(date)}`}</span>
                    <span className="sr-only">{longDate(date)}:</span>
                  </b>
                  <span aria-hidden="true" className="hidden text-[11px] text-mut max-phone:block">{done == null ? "–" : `${done}/3`}</span>
                  {c ? (
                    <span className="flex flex-col gap-0.5 max-phone:sr-only">
                      <span className="text-mut">
                        {(c.waterMl / 1000).toFixed(1)} L, {c.proteinG} g
                      </span>
                      <span className="text-mut">{mg} mg caffeine</span>
                      <span className={done === 3 ? "text-mint" : "text-mut"}>{done} of 3 goals</span>
                    </span>
                  ) : (
                    <span className="text-mut max-phone:sr-only">Not logged</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
        <Arrow href={later && href(later, today)} name="Later days" />
      </div>
    </Card>
  );
}
