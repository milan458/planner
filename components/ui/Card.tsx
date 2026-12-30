import type { CSSProperties, ReactNode } from "react";

type Props = {
  label: string;
  note?: ReactNode;
  noteTone?: "mut" | "good" | "warn";
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
};

const tones = { mut: "text-mut", good: "text-mint", warn: "text-amber" };

/** A labelled panel on the dashboard grid. Cards never nest. */
export function Card({ label, note, noteTone = "mut", className = "", style, children }: Props) {
  return (
    <section
      aria-label={label}
      data-card
      style={style}
      className={`relative flex min-w-0 flex-col gap-2.5 overflow-hidden rounded-card border border-line bg-panel p-[18px] shadow-card ${className}`}
    >
      <div className="flex min-h-[1lh] items-center justify-between gap-2.5">
        <h2 className="font-display leading-[normal] font-medium">{label}</h2>
        {note && <span className={`text-right text-xs ${tones[noteTone]}`}>{note}</span>}
      </div>
      {children}
    </section>
  );
}
