"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Chip } from "@/components/ui/Chip";
import { screens } from "./nav";

type Props = { name: string; goal: string; synced: string | null };

export function Sidebar({ name, goal, synced }: Props) {
  const path = usePathname();

  return (
    <aside className="flex min-w-0 flex-col gap-1.5 p-2">
      <div className="flex items-center gap-2.5 px-2 pt-2 pb-4 font-display text-[19px] leading-[normal] font-semibold">
        <i
          aria-hidden="true"
          className="size-5 rounded-full bg-cream shadow-[0_0_0_5px_rgba(244,227,181,.18),0_0_22px_rgba(244,227,181,.7)]"
        />
        Dayline
      </div>

      <nav aria-label="Screens">
        <ul className="flex flex-col gap-0.5 max-shell:flex-row max-shell:flex-wrap max-phone:grid max-phone:grid-cols-3">
          {screens.map(({ href, label, icon }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={path === href ? "page" : undefined}
                className="flex min-h-11 items-center gap-2.5 rounded-[14px] border border-transparent px-3 text-mut transition-colors duration-200 hover:text-ink aria-[current=page]:border-[rgba(120,160,255,.35)] aria-[current=page]:bg-linear-to-r aria-[current=page]:from-blue/34 aria-[current=page]:to-blue/6 aria-[current=page]:font-medium aria-[current=page]:text-ink max-phone:gap-1.5 max-phone:px-2"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  className="size-4 flex-none fill-none stroke-current stroke-[1.4]"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {icon}
                </svg>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-auto flex flex-col gap-2 rounded-[18px] border border-line bg-linear-160 from-blue/28 to-mint/14 p-3.5 max-shell:hidden">
        <Chip tone={synced ? "good" : "plain"} className="self-start">
          {synced ?? "Not synced yet"}
        </Chip>
        <div className="font-display text-[15px] leading-[normal] font-medium">{name}</div>
        <div className="text-xs text-mut">{goal}</div>
      </div>
    </aside>
  );
}
