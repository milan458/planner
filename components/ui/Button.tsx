import Link from "next/link";
import type { ComponentProps } from "react";

const variants = {
  primary: "bg-cream px-[18px] font-semibold text-cream-ink hover:brightness-105",
  ghost: "border border-line bg-white/6 px-4 font-medium hover:bg-white/10",
};

const base =
  "inline-flex min-h-11 items-center justify-center rounded-full transition-[background-color,filter] duration-200";

type Variant = { variant?: keyof typeof variants };

export function Button({ variant = "primary", className = "", ...props }: ComponentProps<"button"> & Variant) {
  return <button type="button" className={`${base} ${variants[variant]} ${className}`} {...props} />;
}

/** Looks like a Button, but goes somewhere, so it is a real link. */
export function ButtonLink({ variant = "primary", className = "", ...props }: ComponentProps<typeof Link> & Variant) {
  return <Link className={`${base} ${variants[variant]} ${className}`} {...props} />;
}
