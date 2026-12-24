"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const card = (id: string) => document.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`);

/** Moves the focus into the side window and back to its card, and closes it with Escape. */
export function SideWindowKeys({
  id,
  shown,
  closeHref,
}: {
  /** Of the card. */
  id: string;
  /** Changes with what the window shows. */
  shown: string;
  closeHref: string;
}) {
  const router = useRouter();

  useEffect(() => {
    const side = document.getElementById("side-window")!;
    side.focus({ preventScroll: true });
    if (!location.hash) {
      side.scrollTop = 0;
      // On a small screen the window is the page, which still stands where the list was.
      if (getComputedStyle(side).position !== "sticky") window.scrollTo(0, 0);
    }
    // The cards move when they get less room.
    card(id)?.closest("li")?.scrollIntoView({ block: "nearest" });
    return () => {
      // After the change, when the card is visible again. Another card's window has the focus by now.
      requestAnimationFrame(() => {
        if (document.getElementById("side-window")) return;
        // A tab was pressed: that starts at the top of the page.
        if (document.activeElement?.closest("nav")) return;
        card(id)?.closest("li")?.scrollIntoView({ block: "nearest" });
        card(id)?.focus({ preventScroll: true });
      });
    };
  }, [id, shown]);

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // There, Escape has its own meaning.
      if (event.target instanceof Element && event.target.closest("input, select, textarea"))
        return;
      router.push(closeHref, { scroll: false });
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [router, closeHref]);

  return null;
}
