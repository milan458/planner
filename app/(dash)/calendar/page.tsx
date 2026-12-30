import type { Metadata } from "next";
import { Screen } from "@/components/shell/Screen";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage() {
  return (
    <Screen verdict="Calendar." fact="This screen arrives in stage 4.">
      <Card label="Not built yet" className="col-span-12 min-h-[640px] max-phone:col-span-1">
        <p className="max-w-[60ch] text-mut">A month of planned and done sessions, with the detail for each day.</p>
      </Card>
    </Screen>
  );
}
