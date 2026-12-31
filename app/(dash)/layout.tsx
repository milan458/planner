import type { ReactNode } from "react";
import { AutoRefresh } from "@/components/shell/AutoRefresh";
import { Lights } from "@/components/shell/Lights";
import { Sidebar } from "@/components/shell/Sidebar";
import { Window } from "@/components/shell/Window";
import { load, status } from "@/lib/server";
import { activePlan } from "@/lib/plans/store";
import { goalLine } from "@/lib/settings";
import { planLine } from "@/lib/views/plan";

// Every figure comes from the local database at the moment you look.
export const dynamic = "force-dynamic";

export default function DashLayout({ children }: { children: ReactNode }) {
  const { demo, db, settings, now } = load();
  const plan = activePlan(db, now.date);
  const { updated } = status();
  return (
    <>
      <Lights />
      <Window>
        <Sidebar name={demo ? "Sample profile" : "Your data"} goal={plan ? planLine(plan, now.date) : goalLine(settings, now.date)} synced={updated && `Synced ${updated}`} />
        {children}
      </Window>
      {!demo && <AutoRefresh />}
    </>
  );
}
