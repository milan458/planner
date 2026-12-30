"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { gsap, still } from "@/components/motion";

/**
 * The card grid, its entrance, and zoom: press Z over a card to enlarge it, Esc to put it back.
 * The cards start hidden in CSS (data-entrance="wait"), so they never flash before the entrance.
 */
export function CardGrid({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const grid = ref.current!;
    const cards = gsap.utils.toArray<HTMLElement>("[data-card]", grid);
    grid.dataset.entrance = "done";
    if (still()) return;
    const tween = gsap.from(cards, {
      y: 24, opacity: 0, filter: "blur(10px)", duration: 0.9, ease: "expo.out", stagger: 0.05,
      clearProps: "filter,transform,opacity",
    });
    return () => void tween.revert();
  }, []);

  useLayoutEffect(() => {
    let over: HTMLElement | null = null;
    let zoomed: HTMLElement | null = null;
    const cardOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>("[data-card]") : null);

    const close = () => {
      if (!zoomed) return;
      const card = zoomed;
      zoomed = null;
      delete card.dataset.zoomed;
      shade.current!.dataset.on = "false";
      gsap.to(card, { x: 0, y: 0, scale: 1, duration: still() ? 0 : 0.5, ease: "expo.out", clearProps: "transform,zIndex", overwrite: true });
    };
    const openCard = (card: HTMLElement) => {
      gsap.killTweensOf(card);
      gsap.set(card, { clearProps: "transform,filter,opacity" });
      const box = card.getBoundingClientRect();
      const scale = Math.max(1, Math.min((innerWidth * 0.9) / box.width, (innerHeight * 0.88) / box.height, 2.4));
      zoomed = card;
      card.dataset.zoomed = "true";
      shade.current!.dataset.on = "true";
      gsap.set(card, { zIndex: 40 });
      gsap.to(card, {
        x: innerWidth / 2 - (box.left + box.width / 2), y: innerHeight / 2 - (box.top + box.height / 2), scale,
        duration: still() ? 0 : 0.6, ease: "expo.out",
      });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close();
      if (e.key.toLowerCase() !== "z" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest("input:not([type=range]), textarea, select")) return;
      if (zoomed) return close();
      const card = cardOf(document.activeElement) ?? over;
      if (card && ref.current?.contains(card)) openCard(card);
    };
    const onOver = (e: PointerEvent) => (over = cardOf(e.target));
    const onClick = (e: MouseEvent) => {
      if (zoomed && cardOf(e.target) !== zoomed) close();
    };
    addEventListener("keydown", onKey);
    addEventListener("pointerover", onOver);
    addEventListener("scroll", close, { passive: true });
    addEventListener("resize", close);
    addEventListener("click", onClick);
    return () => {
      close();
      removeEventListener("keydown", onKey);
      removeEventListener("pointerover", onOver);
      removeEventListener("scroll", close);
      removeEventListener("resize", close);
      removeEventListener("click", onClick);
    };
  }, []);

  return (
    <div ref={ref} data-entrance="wait" className="grid grid-flow-row-dense grid-cols-12 gap-3.5 max-phone:grid-cols-1">
      {children}
      <div ref={shade} data-on="false" aria-hidden="true" className="zoom-shade" />
    </div>
  );
}
