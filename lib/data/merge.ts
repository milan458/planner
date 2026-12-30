import type { Workout } from "./types";

/**
 * Two sources, one workout: starts within 5 minutes and lengths within 20%.
 * `list` must be ordered with the preferred source first. The preferred copy is
 * kept and only its gaps are filled.
 */
export function mergeWorkouts(list: Workout[]): Workout[] {
  const kept: Workout[] = [];
  for (const w of list) {
    const twin = kept.find(
      (k) =>
        k.source !== w.source &&
        !k.ids.some((id) => id.startsWith(`${w.source}:`)) &&
        Math.abs(Date.parse(k.start) - Date.parse(w.start)) <= 5 * 60_000 &&
        Math.abs(k.durationS - w.durationS) <= 0.2 * Math.max(k.durationS, w.durationS),
    );
    if (!twin) {
      kept.push({ ...w, ids: [w.id] });
      continue;
    }
    twin.ids.push(w.id);
    twin.distanceM ??= w.distanceM;
    twin.ascentM ??= w.ascentM;
    twin.avgHr ??= w.avgHr;
    twin.maxHr ??= w.maxHr;
    twin.hasRoute ||= w.hasRoute;
    if (twin.type === "other") twin.type = w.type;
  }
  return kept.sort((a, b) => (a.start < b.start ? -1 : 1));
}
