import type { Metadata } from "next";
import { CheckinBoard } from "@/components/checkin/CheckinBoard";
import { DayStrip } from "@/components/checkin/DayStrip";
import { barProps } from "@/components/shell/Screen";
import { canLog, newCheckin, readCheckin, readCheckins } from "@/lib/data/checkin";
import { addDays, daysBetween, isDate, longDate } from "@/lib/date";
import { dataset, load } from "@/lib/server";

export const metadata: Metadata = { title: "Check-in" };

export default async function CheckInPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { day } = await searchParams;
  const { db, settings, now } = load();
  const date = isDate(day) && canLog(day, now.date) ? day : now.date;
  const past = date < now.date;
  const saved = readCheckin(db, date);
  const goals = { waterMl: settings.waterGoalMl, proteinG: settings.proteinGoalG, sleepMin: settings.sleepGoalMin, supplements: settings.supplements };

  // Fixed weeks counted back from today, so the strip stays put while days in it are picked.
  const to = addDays(now.date, -7 * Math.floor(daysBetween(date, now.date) / 7));
  const from = addDays(to, -6);
  const earlier = addDays(from, -1);
  const later = to < now.date ? addDays(to, 1) : null;

  return (
    <CheckinBoard
      // Another day is another board.
      key={date}
      bar={{ ...barProps(), date, dateLabel: longDate(date) }}
      initial={saved ?? newCheckin(db, date)}
      nowHour={now.hour}
      past={past}
      logged={saved != null}
      readiness={dataset().derived.get(past ? addDays(date, 1) : date)?.readiness ?? null}
      goals={goals}
    >
      <DayStrip days={readCheckins(db, from, to).reverse()} picked={date} today={now.date} earlier={canLog(earlier, now.date) ? earlier : null} later={later} goals={goals} />
    </CheckinBoard>
  );
}
