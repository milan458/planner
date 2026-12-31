// A guess at which muscles a workout used, from its type and length, or from the
// exercises typed in for it. No watch measures this, so it is always shown as an estimate.
import type { WorkoutType } from "@/lib/data/types";

export const muscles = ["chest", "shoulders", "arms", "core", "back", "glutes", "quads", "hamstrings", "calves"] as const;
export type Muscle = (typeof muscles)[number];
export type MuscleMap = Record<Muscle, number>;
export const muscleNames: Record<Muscle, string> = {
  chest: "Chest", shoulders: "Shoulders", arms: "Arms", core: "Core", back: "Back", glutes: "Glutes", quads: "Quads", hamstrings: "Hamstrings", calves: "Calves",
};
type Share = Partial<MuscleMap>;

const byType: Record<WorkoutType, Share> = {
  run: { calves: 0.9, quads: 0.8, hamstrings: 0.7, glutes: 0.6, core: 0.3 },
  ride: { quads: 0.9, glutes: 0.6, hamstrings: 0.4, calves: 0.4, core: 0.2 },
  strength: { chest: 0.6, shoulders: 0.6, arms: 0.6, back: 0.6, core: 0.5, glutes: 0.5, quads: 0.5, hamstrings: 0.5, calves: 0.2 },
  swim: { shoulders: 0.9, back: 0.8, arms: 0.6, chest: 0.5, core: 0.5, quads: 0.2 },
  row: { back: 0.8, quads: 0.6, arms: 0.5, core: 0.5, glutes: 0.5, hamstrings: 0.4, shoulders: 0.4 },
  walk: { calves: 0.35, quads: 0.25, glutes: 0.25, hamstrings: 0.2 },
  yoga: { core: 0.4, shoulders: 0.25, hamstrings: 0.25, back: 0.25, glutes: 0.2 },
  other: { core: 0.3, quads: 0.3, glutes: 0.2, back: 0.2, shoulders: 0.2 },
};

const byExercise: [RegExp, Share][] = [
  [/deadlift|good ?morning|hip hinge/i, { hamstrings: 1, glutes: 0.9, back: 0.7, core: 0.4 }],
  [/squat|lunge|leg press|step.?up|leg extension/i, { quads: 1, glutes: 0.8, hamstrings: 0.4, core: 0.3 }],
  [/leg curl|hamstring/i, { hamstrings: 1 }],
  [/calf|calves/i, { calves: 1 }],
  [/hip thrust|glute|bridge/i, { glutes: 1, hamstrings: 0.5 }],
  [/bench|push.?up|chest|fly/i, { chest: 1, arms: 0.5, shoulders: 0.5 }],
  [/pull.?up|chin.?up|row|pull.?down|\blat\b/i, { back: 1, arms: 0.6 }],
  [/pullover|superman/i, { back: 1, shoulders: 0.3 }],
  [/overhead|shoulder|military|raise|\bohp\b/i, { shoulders: 1, arms: 0.5 }],
  [/curl|tricep|bicep|dip/i, { arms: 1 }],
  [/plank|dead ?bug|crunch|sit.?up|\babs?\b|core|twist/i, { core: 1 }],
];

/** Effort minutes per muscle for one workout. */
export function musclesFor(type: WorkoutType, minutes: number, exercises: { exercise: string; sets: number }[]): Share {
  const known = type === "strength" ? exercises.flatMap((e) => byExercise.filter(([re]) => re.test(e.exercise)).slice(0, 1).map(([, share]) => ({ share, sets: e.sets }))) : [];
  const totals: Share = {};
  if (!known.length) {
    for (const m of muscles) if (byType[type][m]) totals[m] = byType[type][m]! * minutes;
    return totals;
  }
  // Three to four hard sets are treated like about a quarter of an hour of work.
  for (const { share, sets } of known) for (const m of muscles) if (share[m]) totals[m] = (totals[m] ?? 0) + share[m]! * sets * 4;
  return totals;
}

const saturate = (minutes: number, full: number) => 1 - Math.exp(-minutes / full);

/** `activity` is the last 7 days, 0 to 1. `recovered` is how much of the tiredness has worn off, 0 to 1. */
export function muscleState(sessions: { daysAgo: number; used: Share }[]) {
  const activity = {} as MuscleMap;
  const recovered = {} as MuscleMap;
  for (const m of muscles) {
    let week = 0;
    let tired = 0;
    for (const s of sessions) {
      if (s.daysAgo < 7) week += s.used[m] ?? 0;
      tired += (s.used[m] ?? 0) * 0.5 ** (s.daysAgo / 1.25);
    }
    activity[m] = saturate(week, 90);
    recovered[m] = 1 - saturate(tired, 80);
  }
  return { activity, recovered };
}
