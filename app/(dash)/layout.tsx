import type { ReactNode } from "react";
import { Lights } from "@/components/shell/Lights";
import { Sidebar } from "@/components/shell/Sidebar";
import { Window } from "@/components/shell/Window";
import { sampleProfile } from "@/lib/data/sample";

export default function DashLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Lights />
      <Window>
        <Sidebar {...sampleProfile} />
        {children}
      </Window>
    </>
  );
}
