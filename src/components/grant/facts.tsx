import Link from "next/link";
import { daysLeft, formatDate, formatEuro, formatFunding, notPublished } from "@/lib/grants/format";
import { entryClosed, isLive, todayInBrussels } from "@/lib/grants/live";
import type { Grant } from "@/lib/grants/types";

/** Addresses come from the portal, so only web ones become links. */
export const isWebUrl = (url: string) => /^https?:\/\//i.test(url);

const isEuPortal = (url: string) => url.startsWith("https://ec.europa.eu/info/funding-tenders/");

export function BackLink() {
  return (
    <Link href="/" className="btn">
      All grants
    </Link>
  );
}

/** The portal can go on calling a grant forthcoming after its opening date. */
function opening(opensOn: string | null, now: Date): string {
  if (!opensOn) return "The opening date is not published.";
  if (opensOn > todayInBrussels(now)) return `Opens on ${formatDate(opensOn)}.`;
  return "The opening date has been reached. Check on the official page whether it is open.";
}

function status(grant: Grant, cancelled: boolean, now: Date) {
  if (!isLive(grant, now)) {
    return { label: "Closed", detail: "No new applications are accepted." };
  }
  // The portal can go on calling it open.
  if (cancelled) return { label: "Cancelled", detail: "Check this on the official page." };
  if (grant.portalStatus === "forthcoming") {
    return { label: "Not yet open", detail: opening(grant.opensOn, now) };
  }
  if (entryClosed(grant, now)) {
    return { label: "Stage 2, invited applicants only", detail: null };
  }
  return { label: "Open", detail: null };
}

function timeLeft(date: string, live: boolean, now: Date): string | null {
  const days = daysLeft(date, now);
  if (days < 0) return "Passed";
  if (!live) return null;
  if (days === 0) return "Closes today";
  return days === 1 ? "1 day left" : `${days} days left`;
}

function Deadlines({ grant, live, now }: { grant: Grant; live: boolean; now: Date }) {
  if (grant.deadlines.length === 0) return notPublished;
  // With more than two dates there is no telling which stage each belongs to.
  const staged = grant.twoStage && grant.deadlines.length <= 2;

  return (
    <>
      <ul className="space-y-3">
        {grant.deadlines.map((date, i) => {
          // Earlier cut-offs count for a continuous call, so days to a date would mislead.
          const time = timeLeft(date, live, now);
          const left = grant.continuous && time !== "Passed" ? null : time;
          const final = grant.continuous && i > 0 && i === grant.deadlines.length - 1;
          return (
            <li key={date}>
              {staged && (
                <span className="block text-sm font-medium">
                  {i === 0 ? "Stage 1:" : "Stage 2 (invited applicants only):"}
                </span>
              )}
              {final && <span className="block text-sm font-medium">Final date:</span>}
              <span className={live && left !== "Passed" ? "font-semibold" : "line-through opacity-75"}>
                {formatDate(date)}
              </span>
              {left && <span className="text-muted">, {left}</span>}
            </li>
          );
        })}
      </ul>
      {/* A live grant with dates has one still ahead. */}
      {live && <p className="mt-2 text-sm text-muted">Check the exact hour on the official page</p>}
    </>
  );
}

function deadlineLabel({ continuous, deadlines }: Grant): string {
  if (deadlines.length > 1) return "Deadlines";
  return continuous && deadlines.length === 1 ? "Final date" : "Deadline";
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  const look = children === notPublished ? "text-lg" : "text-2xl leading-tight font-semibold tracking-tight";
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`mt-1 break-words ${look}`}>{children}</dd>
    </div>
  );
}

/** What a reader needs to decide whether the grant is worth reading about. */
export function Facts({
  grant,
  cancelled,
  now,
}: {
  grant: Grant;
  cancelled: boolean;
  now: Date;
}) {
  const { label, detail } = status(grant, cancelled, now);
  const live = isLive(grant, now) && !cancelled;

  return (
    <div className="mt-8">
      <p data-testid="status" className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="stamp text-lg">{label}</span>
        {detail && <span>{detail}</span>}
      </p>
      {live && entryClosed(grant, now) && (
        <p className="mt-4 bg-quiet p-3 font-medium">
          The first stage has closed. New applicants can no longer enter.
        </p>
      )}
      {live && grant.twoStage && grant.deadlines.length > 2 && (
        <p className="mt-4 bg-quiet p-3 font-medium">
          This call has two stages. Check on the official page which one is open.
        </p>
      )}
      {live && grant.continuous && (
        <p className="mt-4 bg-quiet p-3">
          Applications are collected in rounds. The cut-off dates are on the official page.
        </p>
      )}

      <dl className="figures mt-8 grid gap-x-8 gap-y-6 @xl:grid-cols-2 @5xl:grid-cols-3">
        <div className="min-w-0 @xl:row-span-2">
          <dt className="text-sm text-muted">{deadlineLabel(grant)}</dt>
          <dd className="mt-1 text-xl">
            <Deadlines grant={grant} live={live} now={now} />
          </dd>
        </div>
        <Fact label="Funding per project">
          {formatFunding(grant.minContributionEur, grant.maxContributionEur)}
        </Fact>
        <Fact label="Total budget">{formatEuro(grant.budgetEur)}</Fact>
        <Fact label="Expected grants">{grant.expectedGrants ?? notPublished}</Fact>
        <Fact label="Type of action">{grant.actionTypes.join(", ") || notPublished}</Fact>
      </dl>

      <div className="mt-6">
        {isWebUrl(grant.portalUrl) ? (
          <a
            href={grant.portalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
          >
            Open the official page
          </a>
        ) : (
          <p className="text-muted">No link to the official page is published.</p>
        )}
        {/* It shows only a waiting sign when the service behind it does not answer. */}
        {isEuPortal(grant.portalUrl) && (
          <p className="mt-3 max-w-[60ch] text-sm">
            If that page stays empty, the EU&apos;s own service is not answering. Try again later.
            {(grant.descriptionHtml || grant.conditionsHtml) &&
              " The official text is also below, as we last read it."}
          </p>
        )}
      </div>
    </div>
  );
}
