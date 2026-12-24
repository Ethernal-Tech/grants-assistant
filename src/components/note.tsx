"use client";

import Link, { useLinkStatus } from "next/link";
import { useMemo, type PointerEvent, type ReactNode } from "react";
import { engrave } from "@/lib/notes/engraving";

/** The lines behind the words, which no other grant has. */
export function Engraving({ id, large = false }: { id: string; large?: boolean }) {
  const { rosette, band } = useMemo(() => engrave(id), [id]);
  const place = large ? "-top-10 -right-24 w-64 opacity-35 @3xl:-top-16 @3xl:-right-16 @3xl:w-[26rem] @3xl:opacity-60" : "-top-7 -right-7 w-48 opacity-50";
  return (
    <span aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden">
      <svg viewBox="0 0 200 200" className={`engraving absolute aspect-square ${place}`}>
        <path d={rosette} />
      </svg>
      <svg
        viewBox="0 0 600 100"
        preserveAspectRatio="none"
        className={`engraving absolute inset-x-0 bottom-0 w-full opacity-20 ${large ? "h-48" : "h-28"}`}
      >
        <path d={band} />
      </svg>
    </span>
  );
}

export function Notes({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul
      aria-label={label}
      className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(min(100%,23rem),1fr))] gap-4 @5xl:gap-5"
    >
      {children}
    </ul>
  );
}

/** While the side window is on its way. */
function Waiting() {
  const { pending } = useLinkStatus();
  return pending && <span aria-hidden="true" className="absolute inset-x-0 top-0 h-2 bg-ink" />;
}

function turn(event: PointerEvent<HTMLElement>) {
  const note = event.currentTarget;
  const box = note.getBoundingClientRect();
  note.style.setProperty("--x", `${(event.clientX - box.left) / box.width - 0.5}`);
  note.style.setProperty("--y", `${(event.clientY - box.top) / box.height - 0.5}`);
}

/** A banknote that is one big link to its side window. */
export function Note({
  id,
  href,
  title,
  selected,
  paper,
  faded = false,
  amount,
  amountNote,
  round,
  roundNote,
  serial,
  children,
}: {
  id: string;
  href: string;
  title: string;
  /** Its side window is open. */
  selected: boolean;
  paper: string;
  /** Nobody can use it any more. */
  faded?: boolean;
  amount: string;
  amountNote: string;
  /** In the middle of the pattern. */
  round: string;
  roundNote: string;
  serial: string;
  children: ReactNode;
}) {
  return (
    <li
      onPointerMove={turn}
      className={`note scroll-my-6 break-words ${faded ? "paper-grey" : paper} ${
        selected ? "outline-4 outline-offset-4 outline-white" : ""
      }`}
    >
      <Engraving id={id} />
      <span aria-hidden="true" className="foil" />
      <h3 className="col-span-full row-start-2 mt-5 line-clamp-3 self-end text-xl leading-tight" title={title}>
        {/* Its area covers the note. Loaded on a click only: a page has many. */}
        <Link
          href={href}
          scroll={false}
          prefetch={false}
          data-card={id}
          aria-current={selected ? "true" : undefined}
          className="after:absolute after:inset-0"
        >
          {title}
          <Waiting />
        </Link>
      </h3>
      <p className="figures row-start-1">
        <span
          className={`block leading-none font-semibold tracking-tighter ${
            amount.length > 14 ? "text-2xl" : amount.length > 8 ? "text-3xl" : "text-5xl"
          }`}
        >
          {amount}
        </span>{" "}
        <span className="mt-1.5 block text-sm">{amountNote}</span>
      </p>
      <p className="figures col-start-2 row-start-1 flex h-24 flex-col items-center justify-center text-center">
        <span className="bg-page px-1.5 text-3xl leading-none font-semibold tracking-tighter">{round}</span>{" "}
        <span className="bg-page px-1.5 text-xs leading-tight font-medium">{roundNote}</span>
      </p>
      <div className="col-span-full row-start-3 mt-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 text-sm">
        <p>{children}</p>
        <p className="figures max-w-full truncate text-xs tracking-wider">{serial}</p>
      </div>
    </li>
  );
}
