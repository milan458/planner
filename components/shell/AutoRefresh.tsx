"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const EVERY = 5 * 60_000;

/** Picks up what the hourly sync has stored, without a reload. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      if (document.hidden || Date.now() - last < 60_000) return;
      last = Date.now();
      router.refresh();
    };
    const timer = setInterval(refresh, EVERY);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return null;
}
