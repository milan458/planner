import Link from "next/link";

/** A round previous or next link. Where there is nowhere to go, it is shown faded and is not a link. */
export function Arrow({ href, name, back = false }: { href: string | null; name: string; back?: boolean }) {
  const icon = (
    <svg viewBox="0 0 12 12" aria-hidden="true" className="size-3.5 fill-none stroke-current" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={back ? "M8 2L4 6l4 4" : "M4 2l4 4-4 4"} />
    </svg>
  );
  const box = "flex size-11 flex-none items-center justify-center rounded-full border border-line";
  if (!href) return <span aria-hidden="true" className={`${box} opacity-30`}>{icon}</span>;
  return (
    <Link href={href} aria-label={name} scroll={false} className={`${box} hover:bg-white/8`}>
      {icon}
    </Link>
  );
}
