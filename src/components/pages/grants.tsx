"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { notice } from "@/components/ai-form";
import { GrantDetails } from "@/components/grant/details";
import { Filters } from "@/components/list/filters";
import { Opening } from "@/components/list/opening";
import { Colours, GrantNotes } from "@/components/list/notes";
import { Shell } from "@/components/shell";
import { SideWindow } from "@/components/side-window";
import { useGrants, useSearchWords } from "@/components/use-grants";
import { basePath, type GrantList } from "@/lib/data";
import { matchingGrants, pageOf } from "@/lib/grants/list";
import { isLive } from "@/lib/grants/live";
import { listHref, parseQuery } from "@/lib/grants/params";
import { refreshedAt } from "@/lib/grants/refresh";
import { later, monthName, monthOf, monthsFrom, undated } from "@/lib/grants/timeline";

/** A refresh is due every two days, so after three one has failed. */
const STALE_MS = 72 * 3_600_000;

function Notice({ list, now }: { list: GrantList; now: Date }) {
  const isStale = now.getTime() - Date.parse(list.refreshedAt) > STALE_MS;
  const missed = [
    list.searchDown &&
      `The search of the EU portal did not answer at the last refresh. The list of EU calls is from ${refreshedAt(new Date(list.searchDown.topicsFrom))}. Sub-grants of EU projects and calls outside the EU are from ${refreshedAt(new Date(list.searchDown.othersFrom))}, and new ones are missing.`,
    list.missedEit && "The last refresh could not read the EIT website, so EIT calls may be missing.",
  ].filter(Boolean);
  if (!isStale && missed.length === 0) return null;
  return (
    <p className={`mt-6 ${notice}`}>
      {isStale
        ? "Grant data may be out of date. Check dates and amounts on the official page of each grant."
        : missed.join(" ")}
    </p>
  );
}

/** After the number of grants. */
function closing(month: string | undefined): string {
  if (!month) return "";
  if (month === undated) return " with no date";
  return month === later ? " closing later" : ` closing in ${monthName(month)}`;
}

export function GrantsPage() {
  const params = useSearchParams();
  const list = useGrants();
  const [now] = useState(() => new Date());
  const query = useMemo(() => parseQuery(new URLSearchParams(params)), [params]);
  const words = useSearchWords(query.text !== undefined);
  const open = params.get("grant");

  const loaded = list && list !== "failed" ? list : null;
  const live = useMemo(
    () => (loaded?.grants ?? []).filter((grant) => isLive(grant, now)),
    [loaded, now],
  );
  const matching = useMemo(() => matchingGrants(live, query, words, now), [live, query, words, now]);
  const { month, area } = query;
  const inMonth = month ? matching.filter((grant) => monthOf(grant, now) === month) : matching;
  const { items, total, page, pages } = pageOf(inMonth, query.page);
  const filtered =
    listHref({ ...query, area: area === "all" ? undefined : area, sort: undefined }, 1) !== "/";
  const months = useMemo(() => {
    const counts = new Map<string, number>();
    for (const grant of live) {
      const name = monthOf(grant, now);
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...monthsFrom(now), later, undated].flatMap((name) => {
      const count = counts.get(name);
      return count ? [{ name, count }] : [];
    });
  }, [live, now]);
  const searching = query.text !== undefined && words === null;

  // An address with filters is about the list, and so is another page of it.
  const [arrived] = useState(filtered || query.page !== undefined);
  const lastPage = useRef(arrived ? 0 : page);
  const ready = loaded !== null;

  // Filters that are chosen but not drawn yet. Next.js writes the address of what it draws, so for a
  // moment neither the address nor `params` has them.
  const undrawn = useRef<string[]>([]);
  useEffect(() => {
    // An address that is not among them came from a link or the back button, and wins.
    const drawn = undrawn.current.lastIndexOf(params.toString());
    undrawn.current = drawn < 0 ? [] : undrawn.current.slice(drawn + 1);
  }, [params]);

  /** Only the address changes: nothing is loaded, and the open grant stays open. */
  const change = (filter: string, value: string, replace = false) => {
    // Whoever types at the top stays there.
    if (replace) lastPage.current = 1;
    const next = new URLSearchParams(undrawn.current.at(-1) ?? params);
    next.set(filter, value);
    const href = listHref(parseQuery(next), 1, next.get("grant") ?? undefined);
    undrawn.current.push(href.split("?")[1] ?? "");
    const address = `${basePath}${href}`;
    if (replace) window.history.replaceState(null, "", address);
    else window.history.pushState(null, "", address);
  };

  const side = open !== null && (
    <SideWindow
      id={open}
      label="Grant details"
      closeHref={listHref(query, page)}
      fullHref={`/grant/?id=${encodeURIComponent(open)}`}
    >
      <GrantDetails
        id={open}
        summary={loaded?.grants.find(({ id }) => id === open)}
        inPanel
        now={now}
      />
    </SideWindow>
  );

  const listTop = useRef<HTMLElement>(null);
  const toList = useCallback(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    listTop.current?.scrollIntoView({ behavior: still ? "auto" : "smooth" });
  }, []);
  useEffect(() => {
    if (!ready || lastPage.current === page) return;
    lastPage.current = page;
    listTop.current?.scrollIntoView();
  }, [ready, page]);

  return (
    <Shell
      tab="grants"
      side={side}
      top={
        <Opening
          live={live}
          matching={inMonth}
          ready={ready}
          filtered={filtered}
          searching={searching}
          text={query.text}
          now={now}
          onSearch={(text) => change("text", text, true)}
          onShow={toList}
        />
      }
    >
      <section ref={listTop} aria-labelledby="list" className="scroll-mt-8">
        <h2 id="list" className="giant giant-word mt-10 mb-8">
          All grants
        </h2>
        <Filters query={query} live={live} months={months} onChange={change} />
      </section>
      {loaded && <Notice list={loaded} now={now} />}
      {list === null && (
        <p role="status" className="mt-8">
          Loading the grants…
        </p>
      )}
      {list === "failed" && (
        <p role="alert" className={`mt-8 ${notice}`}>
          The grants could not be loaded. Check your connection and reload the page.
        </p>
      )}
      {loaded && (
        <>
          <div className="mt-12 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
            <p role="status" className="text-3xl font-semibold tracking-tight">
              {searching
                ? "Searching the descriptions…"
                : `${total} ${total === 1 ? "grant" : "grants"}${closing(month)}`}
            </p>
            {filtered && (
              <Link href={listHref({ sort: query.sort }, 1)} scroll={false} className="btn">
                Clear filters
              </Link>
            )}
            <Colours />
          </div>

          {total === 0 && !searching && (
            <p className="mt-6 text-2xl">
              {filtered
                ? "No grants match. Try fewer words, or clear the filters."
                : "There are no current grants."}
            </p>
          )}
          {total > 0 && items.length === 0 && (
            <div className="mt-3">
              <p>There is no page {page}.</p>
              <Link href={listHref(query, 1)} scroll={false} className="btn mt-2">
                Go to the first page
              </Link>
            </div>
          )}
          {items.length > 0 && (
            <GrantNotes
              items={items}
              hrefOf={(id) => listHref(query, page, id)}
              open={open}
              sort={query.sort}
              now={now}
            />
          )}
          {items.length > 0 && pages > 1 && (
            <nav aria-label="Pages" className="mt-10 flex flex-wrap items-center gap-4">
              {page > 1 && (
                <Link href={listHref(query, page - 1)} scroll={false} className="btn">
                  Previous page
                </Link>
              )}
              <span className="text-muted">
                Page {page} of {pages}
              </span>
              {page < pages && (
                <Link href={listHref(query, page + 1)} scroll={false} className="btn">
                  Next page
                </Link>
              )}
            </nav>
          )}
          <p className="mt-10 max-w-[80ch] text-sm text-muted">
            Last refresh: {refreshedAt(new Date(loaded.refreshedAt))}. The next one is due two days
            later. AI sorted the grants into areas from their texts. Grey notes take no new
            applicants, or have no published amount.
          </p>
        </>
      )}
    </Shell>
  );
}
