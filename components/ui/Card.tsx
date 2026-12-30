import type { ReactNode } from "react";

type Props = {
  label: string;
  note?: ReactNode;
  className?: string;
  children?: ReactNode;
};

/** A labelled panel on the dashboard grid. Cards never nest. */
export function Card({ label, note, className = "", children }: Props) {
  return (
    <section
      aria-label={label}
      className={`relative flex min-w-0 flex-col gap-2.5 overflow-hidden rounded-card border border-line bg-panel p-[18px] shadow-card ${className}`}
    >
      <div className="flex items-center justify-between gap-2.5">
        <h2 className="font-display leading-[normal] font-medium">{label}</h2>
        {note && <span className="text-xs text-mut">{note}</span>}
      </div>
      {children}
    </section>
  );
}
