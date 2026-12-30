import type { Metadata } from "next";
import { Screen } from "@/components/shell/Screen";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = { title: "Today" };

const quarter = "col-span-3 max-wide:col-span-6 max-phone:col-span-1";
const third = "col-span-4 max-wide:col-span-6 max-phone:col-span-1";
const half = "col-span-6 max-wide:col-span-12 max-phone:col-span-1";

// Stage 1: empty card frames on the final grid. Stage 2 fills them, and their
// content then sets the row heights.
export default function TodayPage() {
  return (
    <Screen verdict="Good to go." fact="5 points over your usual.">
      <Card label="Readiness" className={`${quarter} min-h-[372px]`} />
      <Card label="Energy through the day" note="Dashed is the forecast" className={half} />
      <div className={`${quarter} flex flex-col gap-3.5`}>
        <Card label="HRV" className="min-h-[120px] flex-1" />
        <Card label="Resting HR" className="min-h-[120px] flex-1" />
      </div>
      <Card label="Today’s session" className={`${third} min-h-[255px]`}>
        <ButtonLink href="/calendar" className="mt-auto self-start">
          Open the plan
        </ButtonLink>
      </Card>
      <Card label="Sleep" className={`${third} min-h-[255px]`} />
      <div className={`${third} grid min-h-[255px] grid-cols-2 gap-3.5 max-phone:grid-cols-1`}>
        <Card label="Water" />
        <Card label="Steps" />
      </div>
    </Screen>
  );
}
