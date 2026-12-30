import type { RoutePoint } from "@/lib/data/types";

type LatLon = { lat: number; lon: number };
const R = 6_371_000;
const rad = (deg: number) => (deg * Math.PI) / 180;

export function metresBetween(a: LatLon, b: LatLon) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, h)));
}

/** Metres covered at each point. */
export function trackDistances(points: LatLon[]) {
  let total = 0;
  return points.map((p, i) => (i ? (total += metresBetween(points[i - 1]!, p)) : 0));
}

/**
 * Turns raw GPS readings into stored points: drops jumps no person could make,
 * keeps at most `limit`, and works out pace over about 100 m to calm the noise.
 */
export function buildRoute(raw: { lat: number; lon: number; t: number; ele: number | null }[], limit = 1500): RoutePoint[] {
  const clean: typeof raw = [];
  for (const p of raw) {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon) || (p.lat === 0 && p.lon === 0)) continue;
    const last = clean.at(-1);
    if (last && (p.t <= last.t || metresBetween(last, p) / (p.t - last.t) > 35)) continue;
    clean.push(p);
  }
  const step = Math.max(1, clean.length / limit);
  const points = clean.filter((_, i) => i === clean.length - 1 || Math.floor(i / step) !== Math.floor((i - 1) / step));
  const along = trackDistances(points);
  return points.map((p, i) => {
    let a = i;
    let b = i;
    while (a > 0 && along[i]! - along[a]! < 50) a--;
    while (b < points.length - 1 && along[b]! - along[i]! < 50) b++;
    const metres = along[b]! - along[a]!;
    return { ...p, pace: metres > 10 ? (points[b]!.t - points[a]!.t) / (metres / 1000) : null };
  });
}

/** One row per kilometre or mile. The last one may be partial. */
export function splits(points: RoutePoint[], unitMetres: number) {
  const along = trackDistances(points);
  const rows: { metres: number; seconds: number; climb: number }[] = [];
  let startT = points[0]?.t ?? 0;
  let climb = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    climb += Math.max(0, (b.ele ?? 0) - (a.ele ?? b.ele ?? 0));
    while (along[i]! >= (rows.length + 1) * unitMetres) {
      const edge = (rows.length + 1) * unitMetres;
      const t = a.t + ((edge - along[i - 1]!) / Math.max(1e-6, along[i]! - along[i - 1]!)) * (b.t - a.t);
      rows.push({ metres: unitMetres, seconds: t - startT, climb });
      startT = t;
      climb = 0;
    }
  }
  const rest = (along.at(-1) ?? 0) - rows.length * unitMetres;
  if (rest > unitMetres * 0.05) rows.push({ metres: rest, seconds: points.at(-1)!.t - startT, climb });
  return rows;
}
