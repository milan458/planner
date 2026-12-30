import type { Metadata } from "next";
import { Screen } from "@/components/shell/Screen";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = { title: "Check-in" };

export default function CheckInPage() {
  return (
    <Screen verdict="Check-in." fact="This screen arrives in stage 3.">
      <Card label="Not built yet" className="col-span-12 min-h-[640px] max-phone:col-span-1">
        <p className="max-w-[60ch] text-mut">Water, bedtime, energy, supplements, protein and caffeine, with an estimate for tomorrow.</p>
      </Card>
    </Screen>
  );
}
