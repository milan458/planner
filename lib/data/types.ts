export const workoutTypes = ["run", "ride", "strength", "swim", "walk", "row", "yoga", "other"] as const;
export type WorkoutType = (typeof workoutTypes)[number];
export const typeNames: Record<WorkoutType, string> = {
  run: "Run", ride: "Ride", strength: "Strength", swim: "Swim", walk: "Walk", row: "Row", yoga: "Yoga", other: "Other",
};

export type Sleep = {
  start: string; end: string;
  deep: number | null; rem: number | null; light: number | null; awake: number | null;
  asleep: number;
};
export type Day = {
  hrv: number | null; restingHr: number | null; overnightLow: number | null;
  breathing: number | null; oxygen: number | null; steps: number | null;
  sleep: Sleep | null;
};
export type Workout = {
  id: string; source: string; date: string; start: string; type: WorkoutType; name: string;
  durationS: number; distanceM: number | null; ascentM: number | null;
  avgHr: number | null; maxHr: number | null; hasRoute: boolean;
  /** Every stored copy of this workout, including the one kept. */
  ids: string[];
};
export type RoutePoint = { lat: number; lon: number; t: number; ele: number | null; pace: number | null };
export type PlanSession = {
  id: number; date: string; time: number | null; type: WorkoutType; title: string; note: string | null;
  distanceM: number | null; durationS: number | null; targetHr: number | null; workoutId: string | null;
  planId: string | null; kind: SessionKind | null; exercises: Exercise[] | null;
};
export type SessionKind = "easy" | "long" | "tempo" | "intervals" | "race" | "strength" /** Something that is not training, such as a dinner. It is never counted as done or missed. */ | "event";
/** Reps are aimed for between `low` and `high`. */
export type Exercise = { name: string; sets: number; low: number; high: number };
export type StrengthSet = { id: number; exercise: string; sets: number; reps: number; weightKg: number | null };
export type Cup = { t: number; mg: number };
export type Checkin = {
  waterMl: number; proteinG: number; supplements: boolean[]; cups: Cup[];
  bedtime: number; wake: number; energy: number | null;
};
