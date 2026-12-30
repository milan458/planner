import type { RoutePoint, Workout } from "@/lib/data/types";
import { distance, metresPer, mmss, pace, type Units } from "@/lib/format";
import { splits, trackDistances } from "@/lib/route";

// Slow to fast, one hue. Light enough to read on the dark map.
export const paceColors = ["#2F4FC4", "#4C7DFF", "#7FA2FF", "#B3C7FF", "#F3F5FA"];

export type RouteSegment = { color: string; line: [number, number][] };

/** The route cut into stretches of similar pace, ready to draw. */
export function paceSegments(points: RoutePoint[]) {
  const known = points.map((p) => p.pace).filter((v): v is number => v != null).sort((a, b) => a - b);
  if (known.length < 10) return { segments: [{ color: paceColors[1]!, line: points.map((p): [number, number] => [p.lon, p.lat]) }], slow: null, fast: null };
  const edge = (q: number) => known[Math.min(known.length - 1, Math.floor(q * known.length))]!;
  const cuts = [0.8, 0.6, 0.4, 0.2].map(edge);
  const even = edge(0.1) >= edge(0.9) * 0.99;
  const colorOf = (v: number | null) => (v == null || even ? paceColors[2]! : paceColors[cuts.findIndex((c) => v > c)] ?? paceColors[4]!);
  const segments: RouteSegment[] = [];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const color = colorOf(b.pace);
    const last = segments.at(-1);
    if (last?.color === color) last.line.push([b.lon, b.lat]);
    else segments.push({ color, line: [[a.lon, a.lat], [b.lon, b.lat]] });
  }
  return { segments, slow: edge(0.9), fast: edge(0.1) };
}

export function runStats(w: Workout, units: Units) {
  const stats: { label: string; value: string; unit?: string }[] = [];
  if (w.distanceM) stats.push({ label: "Distance", value: distance(w.distanceM, units, 2), unit: units });
  stats.push({ label: "Time", value: mmss(w.durationS) });
  if (w.distanceM && ["run", "walk"].includes(w.type)) stats.push({ label: "Pace", value: pace(w.distanceM, w.durationS, units), unit: `per ${units}` });
  if (w.avgHr != null) stats.push({ label: "Average heart rate", value: String(Math.round(w.avgHr)), unit: "bpm" });
  if (w.maxHr != null) stats.push({ label: "Highest heart rate", value: String(Math.round(w.maxHr)), unit: "bpm" });
  if (w.ascentM != null) stats.push({ label: "Climb", value: String(Math.round(units === "mi" ? w.ascentM * 3.28084 : w.ascentM)), unit: units === "mi" ? "ft" : "m" });
  return stats;
}

export function routeView(points: RoutePoint[], units: Units) {
  const along = trackDistances(points);
  const total = along.at(-1) ?? 0;
  const unit = metresPer(units);
  const { segments, slow, fast } = paceSegments(points);
  const paceText = (s: number | null) => (s == null ? null : mmss((s * unit) / 1000));

  // Elevation, resampled so the points are evenly spaced along the distance.
  const SAMPLES = 160;
  const feet = units === "mi" ? 3.28084 : 1;
  let j = 0;
  const profile = Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const d = (i / SAMPLES) * total;
    while (j < points.length - 1 && along[j]! < d) j++;
    const p = points[j]!;
    return { at: [p.lon, p.lat] as [number, number], ele: p.ele == null ? null : p.ele * feet, tip: `${(d / unit).toFixed(1)} ${units} · ${p.ele == null ? "no elevation" : `${Math.round(p.ele * feet)} ${units === "mi" ? "ft" : "m"}`}${p.pace ? ` · ${paceText(p.pace)}` : ""}` };
  });

  const rows = splits(points, unit).map((s, i) => ({
    name: s.metres < unit * 0.99 ? (s.metres / unit).toFixed(1) : String(i + 1),
    perUnit: s.seconds / (s.metres / unit), climb: Math.round(s.climb * feet), full: s.metres >= unit * 0.99,
  }));
  const full = rows.filter((r) => r.full).map((r) => r.perUnit);
  const [best, worst] = [Math.min(...full), Math.max(...full)];
  // Bars differ only as much as the paces do: a few seconds must not look like a big gap.
  const spread = Math.max(worst - best, 30);
  const share = (s: number) => Math.min(1, Math.max(0.3, 1 - 0.55 * ((s - best) / spread)));

  return {
    segments, slow: paceText(slow), fast: paceText(fast), profile,
    hasElevation: profile.some((p) => p.ele != null), total,
    splits: rows.map((r) => ({ name: r.name, pace: mmss(r.perUnit), climb: r.climb, best: r.full && r.perUnit === best && worst - best >= 1, share: full.length ? share(r.perUnit) : 1 })),
  };
}
export type RouteView = ReturnType<typeof routeView>;
