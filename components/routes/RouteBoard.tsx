"use client";

import { useState } from "react";
import { LineChart } from "@/components/charts/LineChart";
import { Card } from "@/components/ui/Card";
import { Gap } from "@/components/ui/Gap";
import { span5, span8 } from "@/components/ui/spans";
import type { Units } from "@/lib/format";
import { paceColors, type RouteView } from "@/lib/views/route";
import { RouteMap } from "./RouteMap";

/** The map and its elevation profile. Pointing at the profile shows the place on the map. */
export function RouteBoard({ view, name, units }: { view: RouteView; name: string; units: Units }) {
  const [at, setAt] = useState<number | null>(null);
  const eles = view.profile.map((p) => p.ele).filter((v): v is number => v != null);
  const total = view.profile.at(-1)!.tip.split(" · ")[0]!;
  const unit = units === "mi" ? "ft" : "m";

  return (
    <>
      <Card label={name} note="Coloured by pace" className={`${span8} min-h-[430px] max-phone:min-h-[380px]`}>
        <RouteMap segments={view.segments} marker={at == null ? null : view.profile[at]!.at} label={`Map of ${name}, ${total}, coloured by pace`} className="min-h-[300px] flex-1" />
        {view.slow && view.slow === view.fast && <p className="text-xs text-mut">An even pace, {view.slow} per {units}</p>}
        {view.slow && view.slow !== view.fast && (
          <p className="flex items-center gap-2 text-xs whitespace-nowrap text-mut">
            Slower {view.slow}
            <i aria-hidden="true" className="h-2 w-28 rounded-full max-phone:w-14" style={{ background: `linear-gradient(90deg, ${paceColors.join(",")})` }} />
            {view.fast} faster <span className="ml-auto">per {units}</span>
          </p>
        )}
      </Card>
      <Card label="Elevation" note={eles.length ? `${Math.round(Math.min(...eles))} to ${Math.round(Math.max(...eles))} ${unit}` : undefined} className={`${span5} order-1 min-h-[240px]`}>
        {view.hasElevation ? (
          <LineChart
            series={[{ name: "Elevation", color: "var(--blue)", values: view.profile.map((p) => p.ele), fill: true }]}
            tips={view.profile.map((p, i) => ({ x: i / (view.profile.length - 1), text: p.tip }))}
            label={`Elevation along the route, from ${Math.round(Math.min(...eles))} to ${Math.round(Math.max(...eles))} ${unit}.`}
            xLabels={[{ x: 0, text: `0 ${units}` }, { x: 1, text: total }]}
            onPoint={setAt}
          />
        ) : (
          <Gap>This run was recorded without elevation.</Gap>
        )}
      </Card>
    </>
  );
}
