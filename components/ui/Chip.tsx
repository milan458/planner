import type { ReactNode } from "react";

const tones = {
  plain: "border-line",
  good: "border-mint/50 text-mint",
  warn: "border-amber/50 text-amber",
};

type Props = { tone?: keyof typeof tones; className?: string; children: ReactNode };

/** Small pill for dates, states and stats. */
export function Chip({ tone = "plain", className = "", children }: Props) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border bg-white/5 px-[11px] py-1.5 text-xs ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
