import { Note, Notes } from "@/components/note";
import type { GrantSummary } from "@/lib/data";
import { areaLabels } from "@/lib/grants/areas";
import { daysLeft, formatDate, shortEuro, shortFunding } from "@/lib/grants/format";
import { isQuiet } from "@/lib/grants/list";
import { entryClosed, nextDeadline, todayInBrussels } from "@/lib/grants/live";
import type { GrantQuery } from "@/lib/grants/types";
import { noPaper, paperOf, papers } from "@/lib/notes/engraving";

/** For the middle of the pattern: a few letters, and what they mean. */
function timeOf(grant: GrantSummary, next: string | null, now: Date): [round: string, note: string] {
  if (grant.cancelled) return ["Off", "cancelled"];
  if (entryClosed(grant, now)) return ["Shut", "invited applicants only"];
  if (grant.portalStatus === "forthcoming") {
    const { opensOn } = grant;
    if (opensOn === null || opensOn <= todayInBrussels(now)) return ["Soon", "not yet open"];
    return [formatDate(opensOn, "short").replace(/ \d+$/, ""), "opens"];
  }
  // A continuous call's last date says little about the cut-off that comes first.
  if (grant.continuous) return ["Open", "in rounds"];
  if (next === null) return ["Open", "no date"];
  const days = daysLeft(next, now);
  if (days === 0) return ["Today", "last day"];
  return [`${days}`, days === 1 ? "day left" : "days left"];
}

export function GrantNotes({
  items,
  hrefOf,
  open,
  sort,
  now,
}: {
  items: GrantSummary[];
  hrefOf: (id: string) => string;
  open: string | null;
  sort: GrantQuery["sort"];
  now: Date;
}) {
  return (
    <Notes label="Grants">
      {items.map((grant) => {
        const next = nextDeadline(grant, now);
        const [round, roundNote] = timeOf(grant, next, now);
        const { minContributionEur: min, maxContributionEur: max, budgetEur } = grant;
        // The first amount is what one project gets, when it is known.
        const known = min !== null || max !== null;
        let [amount, amountNote] = ["€ ?", "Amount not published"];
        if (known) {
          amount = shortFunding(min, max);
          amountNote = `for one project${budgetEur === null ? "" : `, ${shortEuro(budgetEur)} in all`}`;
        } else if (budgetEur !== null) [amount, amountNote] = [shortEuro(budgetEur), "for the whole call"];
        return (
          <Note
            key={grant.id}
            id={grant.id}
            href={hrefOf(grant.id)}
            title={grant.title}
            selected={grant.id === open}
            paper={paperOf(grant)}
            faded={isQuiet(grant, now)}
            amount={amount}
            amountNote={amountNote}
            round={round}
            roundNote={roundNote}
            serial={grant.identifier}
          >
            <span className="font-semibold">
              {next ? `${grant.continuous ? "Final date" : "Deadline"} ${formatDate(next, "short")}` : "No deadline published"}
            </span>
            {/* What the list is sorted by has to be visible. */}
            {sort === "newest" && grant.opensOn && grant.portalStatus === "open" && (
              <span>, opened {formatDate(grant.opensOn, "short")}</span>
            )}
            {grant.areas?.length ? (
              <span className="block">{grant.areas.map((area) => areaLabels[area]).join(", ")}</span>
            ) : null}
          </Note>
        );
      })}
    </Notes>
  );
}

/** What the colours mean. */
export function Colours() {
  return (
    <ul aria-label="Colours of the notes" className="flex flex-wrap text-sm font-medium">
      {[...papers, noPaper].map(({ name, label }) => (
        <li key={name} className={`px-3 py-1.5 ${name}`}>
          {label}
        </li>
      ))}
    </ul>
  );
}
