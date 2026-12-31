import type { Metadata } from "next";
import Link from "next/link";
import { RouteBoard } from "@/components/routes/RouteBoard";
import { Screen } from "@/components/shell/Screen";
import { Card } from "@/components/ui/Card";
import { Gap } from "@/components/ui/Gap";
import { span12, span3, span4 } from "@/components/ui/spans";
import { readRoute } from "@/lib/data/routes";
import { longDate, shortDate } from "@/lib/date";
import { distance, pace, plural } from "@/lib/format";
import { dataset, load } from "@/lib/server";
import { routeView, runStats } from "@/lib/views/route";

export const metadata: Metadata = { title: "Routes" };

export default async function RoutesPage({ searchParams }: { searchParams: Promise<{ run?: string }> }) {
  const { run } = await searchParams;
  const { db, settings } = load();
  const { units } = settings;
  const runs = dataset().workouts.filter((w) => w.hasRoute).reverse().slice(0, 40);
  const picked = runs.find((w) => w.ids.includes(run ?? "")) ?? runs[0];
  const points = picked ? readRoute(db, picked) : [];

  if (!picked || points.length < 2) {
    const { waiting, unread } = db.get<{ waiting: number; unread: number }>("SELECT count(*) FILTER (WHERE route_state = 'wanted') AS waiting, count(*) FILTER (WHERE route_state = 'unread') AS unread FROM workout")!;
    const why = waiting
      ? `${plural(waiting, "workout")} waiting for a route. They load a few at a time with each sync. To load them now, run npm run routes.`
      : unread
        ? `${plural(unread, "route file")} could not be read. Run npm run routes to try again and see why.`
        : "WHOOP and Oura do not share GPS tracks here. Garmin, COROS and Apple Watch can.";
    return (
      <Screen verdict="No routes yet." fact={waiting ? "They are on their way." : "They appear after a workout recorded with GPS."}>
        <Card label="Routes" className={`${span12} min-h-[240px]`}>
          <Gap>{why}</Gap>
        </Card>
      </Screen>
    );
  }
  const view = routeView(points, units);

  return (
    <Screen verdict={`${picked.name}.`} fact={longDate(picked.date)}>
      <RouteBoard key={picked.id} view={view} name={picked.name} units={units} />

      <Card label="Runs" note={`${runs.length} with GPS`} className={`${span4} min-h-[430px] max-phone:min-h-0`}>
        <ul className="-mr-2 flex max-h-[380px] flex-col gap-1 overflow-y-auto pr-2">
          {runs.map((w) => (
            <li key={w.id}>
              <Link
                href={`/routes?run=${encodeURIComponent(w.id)}`}
                scroll={false}
                aria-current={w.id === picked.id ? "true" : undefined}
                className="flex min-h-[52px] items-center justify-between gap-3 rounded-[14px] border border-transparent px-3 py-1.5 -outline-offset-2 hover:bg-white/5 aria-[current]:border-[rgba(120,160,255,.35)] aria-[current]:bg-blue/20"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{w.name}</span>
                  <span className="block text-xs text-mut">{shortDate(w.date)}</span>
                </span>
                <span className="text-right">
                  <span className="num text-lg">{w.distanceM ? distance(w.distanceM, units) : "–"}</span> <span className="text-xs text-mut">{units}</span>
                  <span className="block text-xs text-mut">{w.distanceM ? `${pace(w.distanceM, w.durationS, units)} per ${units}` : ""}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      <Card label="Run stats" className={`${span3} order-1 min-h-[240px]`}>
        <dl className="grid flex-1 grid-cols-2 content-between gap-x-3 gap-y-3">
          {runStats(picked, units).map((s) => (
            <div key={s.label}>
              <dt className="text-xs text-mut">{s.label}</dt>
              <dd className="mt-1">
                <span className="num text-[22px]">{s.value}</span> <span className="text-xs text-mut">{s.unit}</span>
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card label="Splits" note={`Per ${units}`} className={`${span4} order-1 min-h-[240px]`}>
        <table className="w-full text-[13px]">
          <thead className="sr-only">
            <tr>
              <th>{units}</th>
              <th>Pace</th>
              <th>Climb</th>
            </tr>
          </thead>
          <tbody>
            {view.splits.map((s) => (
              <tr key={s.name}>
                <td className="w-8 py-[3px] text-mut">{s.name}</td>
                <td className="py-[3px]">
                  <span className={`flex h-[22px] items-center rounded-md px-2 tabular-nums ${s.best ? "bg-cream font-semibold text-cream-ink" : "bg-blue/30"}`} style={{ width: `${s.share * 100}%` }}>
                    {s.pace}
                  </span>
                </td>
                <td className="w-14 py-[3px] text-right text-xs text-mut">+{s.climb} {units === "mi" ? "ft" : "m"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Screen>
  );
}
