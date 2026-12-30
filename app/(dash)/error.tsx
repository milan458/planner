"use client";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export default function ScreenError({ reset }: { reset: () => void }) {
  return (
    <main className="p-1">
      <Card label="Something went wrong" className="min-h-[220px] items-start">
        <p className="text-mut">This screen could not be drawn. Your data is safe. Try again, and if it keeps happening run the doctor command in the README.</p>
        <Button className="mt-auto" onClick={reset}>
          Try again
        </Button>
      </Card>
    </main>
  );
}
