"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Checkin } from "@/lib/data/types";

/** One day's check-in, saved to the computer a moment after every change. */
export function useCheckin(date: string, initial: Checkin) {
  const [state, setState] = useState(initial);
  const [failed, setFailed] = useState(false);
  const router = useRouter();
  const unsaved = useRef<Checkin | null>(null);
  const queue = useRef(Promise.resolve());

  const flush = useCallback(() => {
    const checkin = unsaved.current;
    if (!checkin) return;
    unsaved.current = null;
    const send = async () => {
      try {
        const res = await fetch("/api/checkin", {
          method: "PUT", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ date, checkin }),
        });
        if (!res.ok) throw new Error(String(res.status));
        setFailed(false);
        router.refresh();
      } catch {
        unsaved.current ??= checkin;
        setFailed(true);
      }
    };
    // One at a time, so an older save can never land after a newer one.
    queue.current = queue.current.then(send);
  }, [date, router]);

  useEffect(() => {
    if (state === initial) return;
    unsaved.current = state;
    const timer = setTimeout(flush, 200);
    return () => clearTimeout(timer);
    // `initial` is new on every server refresh; only a change made here should save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, flush]);

  useEffect(() => {
    addEventListener("pagehide", flush);
    return () => {
      removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  const change = useCallback((next: Partial<Checkin> | ((s: Checkin) => Partial<Checkin>)) => {
    setState((s) => ({ ...s, ...(typeof next === "function" ? next(s) : next) }));
  }, []);
  return { state, change, failed };
}
