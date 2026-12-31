import type { Exercise, SessionKind, WorkoutType } from "@/lib/data/types";

export const goals = {
  "5k": { name: "5K", metres: 5000 },
  "10k": { name: "10K", metres: 10_000 },
  half: { name: "Half marathon", metres: 21_097.5 },
  marathon: { name: "Marathon", metres: 42_195 },
  fitness: { name: "General fitness", metres: null },
} as const;
export type Goal = keyof typeof goals;
export const kits = { gym: "A full gym", dumbbells: "Dumbbells", none: "No equipment" } as const;
export type Kit = keyof typeof kits;

export type Answers = {
  runs: boolean; goal: Goal; raceDate: string; weeks: number;
  /** 0 is Monday. */
  runDays: number[]; longDay: number;
  /** What the person runs now, in metres. */
  weekM: number; longM: number;
  strength: boolean; strengthDays: number[]; kit: Kit; minutes: 30 | 45 | 60;
};

export type DraftSession = {
  id: string; date: string; type: WorkoutType; kind: SessionKind | null; title: string; note: string | null; time: number | null;
  distanceM: number | null; durationS: number | null; targetHr: number | null; exercises: Exercise[] | null;
};
export type Draft = {
  answers: Answers; start: string; end: string; sessions: DraftSession[]; warnings: string[];
  /** Set when this changes the plan already in use, from this day on. */
  changes: string | null;
  /** The sessions as they were before the last change, for Undo. */
  before: DraftSession[] | null;
  /** The last thing asked of the assistant, and what came back. */
  talk: { asked: string; reply: string; refused: string[] } | null;
};
