import { planFile } from "@/lib/calendars/file";
import { readPlan } from "@/lib/data/plan";
import { addDays } from "@/lib/date";
import { dataset, load } from "@/lib/server";

/** What is still ahead on the Calendar, as a file to import elsewhere. */
export function GET() {
  const { db, settings, now } = load();
  const ahead = readPlan(db, now.date, addDays(now.date, 730), dataset().workouts).filter((s) => !s.workoutId);
  return new Response(planFile(ahead, settings.units, Date.now()), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="dayline-plan.ics"', "Cache-Control": "no-store" },
  });
}
