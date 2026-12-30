import type { Metadata } from "next";
import { Screen } from "@/components/shell/Screen";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = { title: "Training" };

export default function TrainingPage() {
  return (
    <Screen verdict="Training." fact="This screen arrives in stage 4.">
      <Card label="Not built yet" className="col-span-12 min-h-[640px] max-phone:col-span-1">
        <p className="max-w-[60ch] text-mut">Muscle activity, recovery, fitness and fatigue, training load, effort mix and recent sessions.</p>
      </Card>
    </Screen>
  );
}
