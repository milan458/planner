import type { ReactNode } from "react";

export const screens: { href: string; label: string; icon: ReactNode }[] = [
  {
    href: "/today",
    label: "Today",
    icon: (
      <>
        <rect x="2" y="2" width="5" height="5" rx="1.5" />
        <rect x="9" y="2" width="5" height="5" rx="1.5" />
        <rect x="2" y="9" width="5" height="5" rx="1.5" />
        <rect x="9" y="9" width="5" height="5" rx="1.5" />
      </>
    ),
  },
  {
    href: "/check-in",
    label: "Check-in",
    icon: (
      <>
        <circle cx="8" cy="8" r="5.5" />
        <path d="M5.5 8.2l1.8 1.8 3.4-3.6" />
      </>
    ),
  },
  {
    href: "/sleep",
    label: "Sleep",
    icon: <path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.6 5.6 0 1 0 6.8 6.8z" />,
  },
  {
    href: "/body",
    label: "Body",
    icon: (
      <>
        <rect x="2.5" y="2.5" width="11" height="11" rx="3" />
        <path d="M5.2 7a4 4 0 0 1 5.6 0M8 7.6l1.2-1.9" />
      </>
    ),
  },
  {
    href: "/training",
    label: "Training",
    icon: <path d="M2 8h12M4 5v6M12 5v6M1.5 6.5v3M14.5 6.5v3" />,
  },
  {
    href: "/plan",
    label: "Plan",
    icon: <path d="M3.5 14V2.5M3.5 3.2c3-1.6 5.5 1.6 9 0v6c-3.5 1.6-6-1.6-9 0" />,
  },
  {
    href: "/routes",
    label: "Routes",
    icon: (
      <>
        <circle cx="4" cy="12" r="1.6" />
        <circle cx="12" cy="4" r="1.6" />
        <path d="M5.5 12H10a2 2 0 000-4H6a2 2 0 010-4h4.4" />
      </>
    ),
  },
  {
    href: "/trends",
    label: "Trends",
    icon: <path d="M2 11.5l3.6-4 2.8 2.4L14 4M10.4 4H14v3.6" />,
  },
  {
    href: "/review",
    label: "Review",
    icon: <path d="M3 4.2l1 1 1.8-2M3 8.7l1 1 1.8-2M3 13l1 .8 1.8-2M8.5 4.5H14M8.5 9H14M8.5 13H14" />,
  },
  {
    href: "/calendar",
    label: "Calendar",
    icon: (
      <>
        <rect x="2.5" y="3.5" width="11" height="10" rx="2" />
        <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" />
      </>
    ),
  },
  {
    href: "/sources",
    label: "Sources",
    icon: <path d="M8 2.5v7M5 7l3 3 3-3M3 13h10" />,
  },
];
