"use client";

import { useState } from "react";
import { smooth, type Point } from "@/components/charts/geometry";
import { muscleNames, type Muscle, type MuscleMap } from "@/lib/metrics/muscles";

// Drawn for Dayline. Only the right half is described; the left is its mirror.
const outline: Point[] = [
  [60, 36], [66, 38], [75, 44], [89, 48], [96, 58], [98, 76], [101, 95], [104, 112], [109, 130], [111, 146], [114, 158], [110, 167],
  [105, 159], [104, 146], [98, 127], [93, 109], [88, 88], [84, 74], [83, 92], [78, 112], [83, 134], [85, 156], [82, 184], [77, 200],
  [79, 216], [75, 238], [71, 250], [76, 258], [63, 259], [64, 248], [66, 222], [65, 202], [63, 172], [60, 150],
];

type Shape = { muscle: Muscle; points: Point[] };
const arms: Shape[] = [
  { muscle: "arms", points: [[88, 76], [94, 74], [99, 92], [99, 104], [94, 105], [90, 90]] },
  { muscle: "arms", points: [[96, 111], [102, 111], [107, 130], [108, 144], [104, 142], [99, 126]] },
];
const front: Shape[] = [
  { muscle: "shoulders", points: [[77, 48], [88, 50], [95, 60], [95, 71], [88, 68], [82, 57]] },
  { muscle: "chest", points: [[61.5, 55], [72, 53], [81, 59], [84, 69], [76, 77], [61.5, 75]] },
  ...arms,
  { muscle: "core", points: [[61.5, 80], [70, 81], [71, 100], [69, 124], [61.5, 138]] },
  { muscle: "core", points: [[74, 82], [81, 79], [80, 96], [76, 112], [79, 128], [72, 130], [74, 106]] },
  { muscle: "quads", points: [[63.5, 154], [71, 142], [81, 142], [83, 164], [79, 188], [71, 196], [66.5, 186]] },
  { muscle: "calves", points: [[67.5, 207], [74, 205], [77, 218], [73, 238], [69, 238]] },
];
const back: Shape[] = [
  { muscle: "shoulders", points: [[79, 48], [88, 50], [95, 60], [95, 71], [89, 69], [83, 58]] },
  { muscle: "back", points: [[61.5, 42], [69, 45], [77, 52], [83, 68], [82, 90], [74, 108], [61.5, 120]] },
  ...arms,
  { muscle: "glutes", points: [[61.5, 126], [72, 122], [81, 131], [83, 145], [73, 152], [61.5, 148]] },
  { muscle: "hamstrings", points: [[63.5, 157], [73, 156], [83, 153], [81, 176], [76, 195], [67, 195]] },
  { muscle: "calves", points: [[66.5, 206], [76, 204], [78, 217], [73, 234], [68.5, 233]] },
];
const closed = (p: Point[]) => {
  // Two points of overlap at each end keep the join as smooth as the rest.
  const curve = smooth([...p, p[0]!, p[1]!]);
  return `${curve.slice(0, curve.lastIndexOf(" C"))}Z`;
};
const body = `${smooth(outline)}Z`;

const word = (v: number) => (v < 0.15 ? "rested" : v < 0.45 ? "light" : v < 0.75 ? "moderate" : "high");

/** Front and back, coloured by estimated activity over the last 7 days. */
export function MuscleFigure({ activity }: { activity: MuscleMap }) {
  const [on, setOn] = useState<Muscle | null>(null);
  const label = `Estimated muscle activity over the last 7 days. ${(Object.keys(muscleNames) as Muscle[]).map((m) => `${muscleNames[m]} ${word(activity[m])}`).join(", ")}.`;

  const half = (shapes: Shape[]) => (
    <>
      <path d={body} fill="#161B2B" />
      {shapes.map((s, i) => (
        <path
          key={i}
          d={closed(s.points)}
          fill={`color-mix(in srgb, var(--blue) ${Math.round(10 + activity[s.muscle] * 90)}%, #222940)`}
          stroke={on === s.muscle ? "var(--cream)" : "#0A0D18"}
          strokeWidth="1.2"
          onPointerEnter={() => setOn(s.muscle)}
          onPointerLeave={() => setOn(null)}
        />
      ))}
    </>
  );
  const figure = (shapes: Shape[], name: string, x: number) => (
    <g transform={`translate(${x} 0)`}>
      <path d="M54 28H66V44H54Z" fill="#161B2B" />
      <ellipse cx="60" cy="19" rx="11" ry="14" fill="#1C2236" />
      {half(shapes)}
      <g transform="translate(120 0) scale(-1 1)">{half(shapes)}</g>
      <text x="60" y="274" textAnchor="middle" fontSize="10" fill="var(--mut)">
        {name}
      </text>
    </g>
  );

  return (
    <div className="flex flex-1 flex-col gap-2">
      <svg viewBox="0 0 270 278" role="img" aria-label={label} className="mx-auto min-h-0 w-full max-w-[330px] flex-1">
        {figure(front, "Front", 0)}
        {figure(back, "Back", 150)}
      </svg>
      <div className="flex items-center justify-between gap-3 text-xs text-mut">
        <span aria-hidden="true">{on ? `${muscleNames[on]}: ${word(activity[on])}` : "Point at a muscle"}</span>
        <span className="flex items-center gap-2">
          Less
          <i aria-hidden="true" className="h-2 w-20 rounded-full bg-linear-to-r from-[#222940] to-blue" />
          More
        </span>
      </div>
    </div>
  );
}
