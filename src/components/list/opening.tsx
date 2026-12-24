"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState, type CSSProperties } from "react";
import { Coin, wholeCoin } from "@/components/coin";
import type { GrantSummary } from "@/lib/data";
import type { Spot, View } from "@/lib/coin/scene";
import { firstRow, piles } from "@/lib/coin/shape";
import { areaLabels, isInArea, otherAreas, type AreaFilter } from "@/lib/grants/areas";
import { formatDate, moneyOf } from "@/lib/grants/format";
import { nextDeadline } from "@/lib/grants/live";
import { listHref } from "@/lib/grants/params";
import { SearchInput } from "./search-input";

/** Found grants that are named beside the coin. */
const NAMED = 5;
const nameOf = (area: AreaFilter) =>
  area === otherAreas ? "Other" : areaLabels[area as keyof typeof areaLabels];

/** The coin of all grants: a search breaks it, and further down it falls into a pile for each area. */
export function Opening({
  live,
  ready,
  matching,
  filtered,
  searching,
  text,
  now,
  onSearch,
  onShow,
}: {
  live: GrantSummary[];
  /** The grants are here. */
  ready: boolean;
  matching: GrantSummary[];
  filtered: boolean;
  /** The descriptions are not here yet. */
  searching: boolean;
  text: string | undefined;
  now: Date;
  onSearch: (text: string) => void;
  /** To the list. */
  onShow: () => void;
}) {
  const router = useRouter();
  /** This browser cannot draw the coin, so no words may speak of it. */
  const [flat, setFlat] = useState(false);
  const named = useRef<HTMLOListElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const found = useMemo(
    () => (filtered ? new Map(matching.map(({ id }, i) => [id, i])) : null),
    [matching, filtered],
  );
  const stacks = useMemo(
    () => piles.map((area) => ({ area, count: live.filter(({ areas }) => isInArea(areas, area)).length })),
    [live],
  );
  const rowsOfStacks = [stacks.slice(0, firstRow), stacks.slice(firstRow)];
  const highest = rowsOfStacks.map((row) => Math.max(1, ...row.map(({ count }) => count)));

  const view = useCallback(
    (canvas: HTMLCanvasElement, still: boolean): View => {
      const box = canvas.getBoundingClientRect();
      const [w, h] = [box.width, box.height];
      const narrow = w < 896;
      const inCanvas = (element: Element) => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return { left: left - box.left, top: top - box.top, width, height };
      };
      const rows = [...(named.current?.querySelectorAll("[data-spot]") ?? [])].flatMap((element): Spot[] => {
        const { left, top, width, height } = inCanvas(element);
        return width ? [{ x: left + width / 2, y: top + height / 2, r: width / 2 }] : [];
      });
      const way = 1 - (stage.current!.getBoundingClientRect().top / h - 0.12) / 0.7;
      const poured = still ? Number(way > 0.5) : Math.min(1, Math.max(0, way));
      let laid: View["piles"] = [];
      if (poured > 0) {
        const places = [...stage.current!.querySelectorAll("[data-pile]")].map(inCanvas);
        // On a phone they are below each other.
        const lies = places[0]!.left === places[1]!.left;
        laid = places.map(({ left, top, width, height }, i) => ({
          lies,
          step: (lies ? width : height) / Math.max(1, stacks[i]!.count),
          x: lies ? left : left + width / 2,
          // The nearer edge of the lowest piece hangs below its middle.
          y: lies ? top + height / 2 : top + height - 6,
          r: lies ? height / 2 : Math.min(width * 0.38, 50),
        }));
      }
      let coin: Spot = { x: w * 0.69, y: h * 0.5, r: Math.min(h * 0.43, w * 0.27) };
      // Not over the names of those that were found.
      if (found) coin = { x: w * 0.745, y: h * 0.51, r: Math.min(h * 0.38, w * 0.215) };
      if (narrow) coin = found ? { x: w / 2, y: h * 0.55, r: Math.min(w * 0.26, h * 0.12) } : { x: w / 2, y: h * 0.475, r: Math.min(w * 0.38, h * 0.18) };
      return { ...wholeCoin, coin, found, rows, piles: laid, poured };
    },
    [found, stacks],
  );

  let status = flat ? `${live.length} EU grants.` : `This coin is made of ${live.length} EU grants.`;
  if (!ready) status = "";
  else if (searching) status = "Searching the descriptions…";
  else if (filtered && matching.length === 0) status = "No grant matches. Try one word.";
  else if (filtered) status = `${matching.length} ${matching.length === 1 ? "grant" : "grants"} found`;
  const hasNamed = filtered && matching.length > 0;

  return (
    <section aria-label="All grants as a coin" className="@container relative">
      <Coin
        grants={live}
        view={view}
        now={now}
        onOpen={(id) => router.push(`/grant/?id=${encodeURIComponent(id)}`)}
        onMissing={() => setFlat(true)}
        className="sticky top-0 h-dvh w-full"
      />
      {/* Over the coin, which still feels the mouse between the words. */}
      <div className="pointer-events-none relative -mt-[100dvh] px-4 sm:px-6 lg:px-10">
        <div className="relative flex min-h-[max(100dvh,42rem)] flex-col justify-between gap-6 pt-28 pb-8 @4xl:pb-12">
          <h1
            className={`giant max-w-[7.6ch] transition duration-500 @max-4xl:max-w-none ${
              hasNamed ? "-translate-y-5 opacity-0" : ""
            }`}
          >
            One piece of this could be yours
          </h1>
          {hasNamed && (
            <ol
              ref={named}
              aria-label="Found first"
              className="pointer-events-auto absolute top-28 left-0 w-full @4xl:w-[46%]"
            >
              {matching.slice(0, NAMED).map((grant, i) => {
                const next = nextDeadline(grant, now);
                return (
                  <li key={grant.id} className={
                      i > 2
                        ? "@max-4xl:hidden [@media(max-height:54rem)]:hidden"
                        : i > 1
                          ? "[@media(max-height:44rem)]:@max-4xl:hidden"
                          : ""
                    }>
                    <Link
                      href={`/grant/?id=${encodeURIComponent(grant.id)}`}
                      prefetch={false}
                      className="group flex items-center gap-4 py-2 @4xl:gap-6 @4xl:py-3"
                    >
                      <span data-spot aria-hidden="true" className="size-11 shrink-0 @4xl:size-16" />
                      <span className="min-w-0">
                        <span className="line-clamp-2 leading-tight font-medium group-hover:text-link @4xl:text-xl">
                          {grant.title}
                        </span>
                        <span className="mt-1 block text-sm text-muted">
                          {moneyOf(grant) ?? "Amount not published"}
                          {next && `, closes ${formatDate(next, "short")}`}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
          <form
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              onShow();
            }}
            className="pointer-events-auto max-w-3xl"
          >
            <label htmlFor="opening-search" className="text-lg">
              {flat ? "Type a topic" : "Type a topic and watch the coin break"}
            </label>
            <SearchInput
              id="opening-search"
              text={text}
              placeholder="batteries, museums, cancer"
              onType={onSearch}
              className="mt-1 w-full border-b-2 border-white bg-transparent py-3 text-2xl font-medium outline-none placeholder:text-white/55 focus-visible:border-link focus-visible:shadow-[0_3px_0_var(--link)] sm:text-3xl @4xl:text-5xl"
            />
            <p role="status" className="mt-3 text-lg">
              {status}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="submit" className="btn btn-primary">
                {hasNamed ? "Show them" : "Go to the list"}
              </button>
              <Link href="/match/" className="btn bg-page">
                Describe your idea instead
              </Link>
            </div>
          </form>
        </div>

        <div aria-hidden="true" className="h-[55dvh]" />

        <div
          ref={stage}
          className="flex min-h-dvh flex-col pt-12 pb-6"
          style={
            {
              // Both rows fit on the screen, when it is not too low for that.
              "--step": `calc(max(16rem, 100dvh - 32rem) / ${highest[0]! + highest[1]!})`,
              "--wide-step": `calc(44cqi / ${Math.max(...highest)})`,
            } as CSSProperties
          }
        >
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h2 className="giant">{flat ? "Pick an area" : "Pick a pile"}</h2>
            <p className="max-w-[44ch] text-lg">
              {flat
                ? "A grant that is about more than one thing is in more than one area."
                : "Every piece is a grant. One that is about more than one thing lies in more than one pile."}
            </p>
          </div>
          <div className="mt-12 flex flex-1 flex-col justify-end @4xl:gap-8">
            {rowsOfStacks.map((row, i) => (
              <ul key={i} aria-label={i ? "More areas" : "Areas"} className="pointer-events-auto @4xl:flex">
                {row.map(({ area, count }) => (
                  <li key={area} className="min-w-0 flex-1">
                    <Link
                      href={listHref({ area }, 1)}
                      scroll={false}
                      onClick={onShow}
                      className="group flex h-full min-h-11 items-center gap-3 @4xl:flex-col @4xl:justify-end @4xl:gap-0"
                    >
                      <span
                        data-pile
                        aria-hidden="true"
                        style={{ "--count": count } as CSSProperties}
                        className="h-7 w-[calc(var(--count)*var(--wide-step))] shrink-0 @max-4xl:order-2 @4xl:h-[calc(var(--count)*var(--step))] @4xl:w-full"
                      />
                      <span className="flex min-h-11 w-[44%] shrink-0 items-center gap-2 leading-tight font-medium group-hover:text-link @4xl:mt-6 @4xl:min-h-20 @4xl:w-full @4xl:flex-col @4xl:items-center @4xl:gap-1 @4xl:px-1 @4xl:text-center @4xl:text-sm">
                        <span className="figures min-w-10 text-xl leading-none @4xl:text-3xl">{count}</span>{" "}
                        <span className="min-w-0 max-w-full break-words">{nameOf(area)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
