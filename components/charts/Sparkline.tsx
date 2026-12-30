"use client";

import { runs, straight, type Point } from "./geometry";
import { Plot } from "./Plot";

type Reading = { value: number | null; tip: string };

/** A small trend line, with the normal range as a band behind it. Missing days are gaps. */
export function Sparkline({ data, band, label }: { data: Reading[]; band?: { low: number; high: number } | null; label: string }) {
  const values = data.map((d) => d.value).filter((v): v is number => v != null);
  const all = [...values, ...(band ? [band.low, band.high] : [])];
  const [lo, hi] = [Math.min(...all), Math.max(...all)];
  const pad = (hi - lo || 2) * 0.25;
  const y = (v: number) => 44 - ((v - lo + pad) / (hi - lo + 2 * pad || 1)) * 44;
  const x = (i: number) => i / Math.max(1, data.length - 1);

  return (
    <Plot className="h-11 w-full" label={label} tips={data.map((d, i) => ({ x: x(i), text: d.tip }))}>
      <svg viewBox="0 0 200 44" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full fill-none">
        {band && <rect y={y(band.high)} width="200" height={y(band.low) - y(band.high)} rx="4" fill="rgba(76,125,255,.2)" />}
        {runs(data.map((d) => d.value)).map(({ at, items }) => {
          const points = items.map((v, i): Point => [x(at + i) * 200, y(v)]);
          if (points.length === 1) points.push([points[0]![0] + 0.01, points[0]![1]]);
          return <path key={at} d={straight(points)} stroke="#E9EEFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />;
        })}
      </svg>
    </Plot>
  );
}
