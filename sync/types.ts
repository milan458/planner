import type { WorkoutType } from "@/lib/data/types";
import type { SourceId } from "@/lib/sources";

/** What a brand's reader hands back. Times are local with an offset; anything unknown is null. */
export type DailyIn = { date: string; hrv?: number | null; restingHr?: number | null; overnightLow?: number | null; breathing?: number | null; oxygen?: number | null; steps?: number | null };
export type SleepIn = { date: string; start: string; end: string; deep: number | null; rem: number | null; light: number | null; awake: number | null; asleep: number | null };
export type RawPoint = { lat: number; lon: number; t: number; ele: number | null };
export type WorkoutIn = {
  id: string; start: string; type: WorkoutType; name: string; durationS: number;
  distanceM: number | null; ascentM: number | null; avgHr: number | null; maxHr: number | null;
  /** The track itself, true if it can be fetched later, or false if there is none. */
  route: RawPoint[] | boolean;
};
export type Batch = { daily: DailyIn[]; sleep: SleepIn[]; workouts: WorkoutIn[]; /** Something the user should know, though the rest was fine. */ warning?: string };

export type Reader = {
  id: SourceId;
  /** The longest stretch of days to ask for at once. */
  chunkDays: number;
  /** Everything from `from` to `to`, both included. */
  read(from: string, to: string): Promise<Batch>;
  route?: { perRun: number; perDay: number; read(id: string): Promise<RawPoint[]> };
};
