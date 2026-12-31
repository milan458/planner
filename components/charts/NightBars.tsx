import Link from "next/link";
import type { SleepView } from "@/lib/views/sleep";

const colors: Record<string, string> = { deep: "var(--blue)", rem: "var(--mint)", light: "var(--cream)", whole: "rgba(255,255,255,.4)" };

/** One column per night, stacked by stage. Each column is a link to that night. */
export function NightBars({ nights, goalMin }: { nights: SleepView["nights"]; goalMin: number }) {
  const top = Math.max(goalMin, ...nights.map((n) => n.asleep ?? 0)) * 1.06;
  return (
    <div className="flex min-h-[230px] flex-1 flex-col">
      <div className="relative flex flex-1">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-white/45" style={{ top: `calc((100% - 44px) * ${1 - goalMin / top})` }} />
        <ul className="flex min-w-0 flex-1 gap-1.5 max-phone:gap-0.5">
          {nights.map((n) => (
            <li key={n.date} className="flex min-w-0 flex-1">
              <Link
                href={`/sleep?night=${n.date}`}
                scroll={false}
                aria-current={n.picked ? "true" : undefined}
                className="group flex min-w-0 flex-1 flex-col rounded-xl -outline-offset-2 hover:bg-white/6 aria-[current]:bg-white/10"
              >
                <span aria-hidden="true" className="flex flex-1 flex-col-reverse items-stretch gap-0.5 px-1 max-phone:px-0.5">
                  {n.parts.map((p) => (
                    <i key={p.key} className="rounded-[4px]" style={{ height: `${(p.min / top) * 100}%`, background: colors[p.key], opacity: n.picked ? 1 : 0.72 }} />
                  ))}
                </span>
                <span className="sr-only">{n.label}</span>
                <span aria-hidden="true" className="flex h-11 flex-col items-center justify-center text-[11px] leading-tight text-mut group-aria-[current]:text-ink">
                  {n.day}
                  <b className="font-medium tabular-nums">{n.number}</b>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <p aria-hidden="true" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mut">
        {[["Deep", "deep"], ["REM", "rem"], ["Light", "light"]].map(([name, key]) => (
          <span key={key} className="flex items-center gap-1.5">
            <i className="size-2.5 rounded-sm" style={{ background: colors[key!] }} /> {name}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <i className="w-4 border-t border-dashed border-white/60" /> Your goal
        </span>
      </p>
    </div>
  );
}
