import type { Metadata } from "next";
import { CheckinBoard } from "@/components/checkin/CheckinBoard";
import { barProps } from "@/components/shell/Screen";
import { newCheckin, readCheckin } from "@/lib/data/checkin";
import { dataset, load } from "@/lib/server";

export const metadata: Metadata = { title: "Check-in" };

export default function CheckInPage() {
  const { db, settings, now } = load();
  return (
    <CheckinBoard
      // A new day starts a new board.
      key={now.date}
      bar={barProps()}
      initial={readCheckin(db, now.date) ?? newCheckin(db, now.date)}
      nowHour={now.hour}
      readiness={dataset().derived.get(now.date)?.readiness ?? null}
      goals={{ waterMl: settings.waterGoalMl, proteinG: settings.proteinGoalG, sleepMin: settings.sleepGoalMin, supplements: settings.supplements }}
    />
  );
}
