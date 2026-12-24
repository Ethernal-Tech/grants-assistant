"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { GrantSummary } from "@/lib/data";
import { drawCoin, type View } from "@/lib/coin/scene";
import { piecesOf } from "@/lib/coin/shape";
import { formatDate, moneyOf } from "@/lib/grants/format";
import { nextDeadline } from "@/lib/grants/live";
import { paperOf } from "@/lib/notes/engraving";

/** The coin, with a piece for each grant, and nothing else to see on the canvas. */
export const wholeCoin: Omit<View, "coin"> = {
  spin: 0,
  found: null,
  rows: [],
  piles: [],
  poured: 0,
  filled: 1,
};

/**
 * For the eyes only: whatever it shows is also on the page in words. `view` is asked before every
 * picture, and gives places in pixels of the canvas.
 */
export function Coin({
  grants,
  view,
  now,
  onOpen,
  onMissing,
  className = "",
}: {
  grants: GrantSummary[];
  view: (canvas: HTMLCanvasElement, still: boolean) => View;
  now: Date;
  /** Without it, the pieces are only to look at. */
  onOpen?: (id: string) => void;
  /** This browser cannot draw it. */
  onMissing?: () => void;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<ReturnType<typeof drawCoin>>(null);
  const latest = useRef(view);
  const missing = useRef(onMissing);
  /** How often the graphics card was lost and came back, as phones do with pages in the background. */
  const [returns, setReturns] = useState(0);
  const [over, setOver] = useState<{ id: string; x: number; y: number } | null>(null);
  const pieces = useMemo(() => piecesOf(grants), [grants]);
  const shown = over && grants.find(({ id }) => id === over.id);

  useEffect(() => {
    latest.current = view;
    missing.current = onMissing;
  }, [view, onMissing]);
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const element = canvas.current!;
    drawing.current = drawCoin(element, () => latest.current(element, still), still);
    if (!drawing.current) missing.current?.();
    // Without this, the browser never gives it back.
    const wait = (event: Event) => event.preventDefault();
    const again = () => setReturns((count) => count + 1);
    element.addEventListener("webglcontextlost", wait);
    element.addEventListener("webglcontextrestored", again);
    return () => {
      element.removeEventListener("webglcontextlost", wait);
      element.removeEventListener("webglcontextrestored", again);
      drawing.current?.stop();
    };
  }, [returns]);
  useEffect(() => {
    if (grants.length > 0) {
      drawing.current?.setPieces(
        grants.map(({ id }) => id),
        pieces,
      );
    }
  }, [grants, pieces, returns]);

  const find = (event: React.MouseEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    const [x, y] = [event.clientX - box.left, event.clientY - box.top];
    const id = drawing.current?.under(x, y);
    return id ? { id, x, y } : null;
  };
  const next = shown && nextDeadline(shown, now);

  return (
    <div aria-hidden="true" className={`overflow-hidden ${className}`}>
      <canvas
        ref={canvas}
        data-testid="coin"
        className={`block size-full ${over ? "cursor-pointer" : ""}`}
        onPointerMove={(event) => onOpen && event.pointerType === "mouse" && setOver(find(event))}
        onPointerLeave={(event) => event.pointerType === "mouse" && setOver(null)}
        onClick={(event) => {
          if (!onOpen) return;
          const found = find(event);
          // A finger cannot point first, so its first touch only shows the grant.
          const pointed = (event.nativeEvent as PointerEvent).pointerType !== "touch" || over?.id === found?.id;
          if (found && pointed) onOpen(found.id);
          else setOver(found);
        }}
      />
      {over && shown && (
        <div
          className={`pointer-events-none absolute top-0 left-0 w-72 p-4 ${paperOf(shown)}`}
          style={{
            translate: `clamp(0.5rem, ${over.x + 16}px, 100cqi - 19rem) min(${over.y + 16}px, 100dvh - 12rem)`,
          }}
        >
          <p className="line-clamp-3 leading-snug font-semibold">{shown.title}</p>
          <p className="mt-2 text-sm">{moneyOf(shown) ?? "Amount not published"}</p>
          <p className="text-sm">{next ? `Closes ${formatDate(next)}` : "No date published"}</p>
        </div>
      )}
    </div>
  );
}
