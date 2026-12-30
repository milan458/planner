import type { Db } from "@/lib/db/open";
import type { RoutePoint, Workout } from "./types";

/** The route of a workout, from whichever stored copy has one. */
export function readRoute(db: Db, workout: Workout): RoutePoint[] {
  for (const id of workout.ids) {
    const points = db.all<RoutePoint>("SELECT lat, lon, t, ele, pace FROM route_point WHERE workout_id = ? ORDER BY seq", id);
    if (points.length > 1) return points;
  }
  return [];
}
