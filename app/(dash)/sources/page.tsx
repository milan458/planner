import type { Metadata } from "next";
import { Screen } from "@/components/shell/Screen";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = { title: "Sources" };

export default function SourcesPage() {
  return (
    <Screen verdict="Sources." fact="This screen arrives in stage 6.">
      <Card label="Not built yet" className="col-span-12 min-h-[640px] max-phone:col-span-1">
        <p className="max-w-[60ch] text-mut">One row per connected device, with its last update and how to fix it.</p>
      </Card>
    </Screen>
  );
}
