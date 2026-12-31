import type { Metadata } from "next";
import Link from "next/link";
import { Bars } from "@/components/charts/Bars";
import { LineChart } from "@/components/charts/LineChart";
import { Screen } from "@/components/shell/Screen";
import { Card } from "@/components/ui/Card";
import { Gap } from "@/components/ui/Gap";
import { span12, span4 } from "@/components/ui/spans";
import { dataset, load } from "@/lib/server";
import { isRange, ranges, trendsView, type RangeKey } from "@/lib/views/trends";

export const metadata: Metadata = { title: "Trends" };

const colors: Record<string, string> = { hrv: "#8FB0FF", resting: "var(--mint)", sleep: "#8FB0FF", readiness: "var(--cream)", steps: "var(--mint)" };

export default async function TrendsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const asked = (await searchParams).range;
  const range: RangeKey = isRange(asked) ? asked : "3m";
  const v = trendsView(dataset(), load().now.date, range);

  return (
    <Screen {...v.headline}>
      <nav aria-label="Time range" className={`${span12} flex flex-wrap items-center gap-1.5`}>
        {(Object.keys(ranges) as RangeKey[]).map((key) => (
          <Link
            key={key}
            href={`/trends?range=${key}`}
            scroll={false}
            aria-current={key === range ? "true" : undefined}
            className="flex min-h-11 items-center rounded-full border border-line px-4 font-medium text-mut hover:bg-white/8 aria-[current]:border-[rgba(120,160,255,.35)] aria-[current]:bg-blue/25 aria-[current]:text-ink"
          >
            {ranges[key].name}
          </Link>
        ))}
        <p className="px-2 text-xs text-mut">{range === "1m" ? "One point per day" : range === "3m" ? "Bold is the 7-day average, faint is each day" : "One point per week"}</p>
      </nav>

      {v.trends.map((t) => (
        <Card key={t.key} label={t.label} note={t.key === "readiness" ? "Estimate" : "Average"} className={`${span4} min-h-[290px]`}>
          <div>
            <p className="text-mut">
              <span className="num text-[30px] text-ink">{t.value ?? "–"}</span> {t.unit}
            </p>
            {t.note && <p className="text-[13px] text-mut">{t.note}</p>}
          </div>
          {t.value == null ? (
            <Gap>This needs at least 7 readings in this time.</Gap>
          ) : (
            <LineChart
              key={range}
              label={t.about}
              digits={t.digits}
              unit={t.axisUnit}
              series={[...(t.days ? [{ name: "Each day", color: "rgba(255,255,255,.22)", values: t.days }] : []), { name: t.label, color: colors[t.key]!, values: t.line, fill: !t.days }]}
              tips={t.tips}
              xLabels={v.xLabels}
            />
          )}
        </Card>
      ))}

      <Card label="Training" note="Total" className={`${span4} min-h-[290px]`}>
        <div>
          <p className="text-mut">
            <span className="num text-[30px] text-ink">{v.training.value ?? "–"}</span> {v.training.any && `in ${v.training.count}`}
          </p>
          {v.training.note && <p className="text-[13px] text-mut">{v.training.note}</p>}
        </div>
        {v.training.any ? (
          <>
            <Bars key={range} tone="blue" className="min-h-[130px] flex-1" data={v.training.bars} label={`Training time ${range === "1m" ? "per day" : "per week"}. ${v.training.value} in ${v.training.count}.${v.training.note ? ` ${v.training.note}.` : ""}`} />
            <p aria-hidden="true" className="flex justify-between text-[11px] text-mut">
              {v.xLabels.map((l) => (
                <span key={l.x}>{l.text}</span>
              ))}
            </p>
          </>
        ) : (
          <Gap>No workouts in this time.</Gap>
        )}
      </Card>
    </Screen>
  );
}
