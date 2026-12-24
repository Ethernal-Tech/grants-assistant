"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { notice } from "@/components/ai-form";
import { Engraving } from "@/components/note";
import { Passage } from "@/components/passage";
import type { MatchResult, Suggestion } from "@/lib/ai/match";
import type { GrantSummary } from "@/lib/data";
import { formatDate, formatFunding, kindLabels, notPublished } from "@/lib/grants/format";
import { entryNote, nextDeadline } from "@/lib/grants/live";
import { programmeName } from "@/lib/grants/programmes";
import { importedNote, matchMarkdown, warning } from "@/lib/match/markdown";
import { amountFit, profileFacts, type Profile } from "@/lib/match/profile";
import { paperOf } from "@/lib/notes/engraving";
import { deleteIdea, type Idea } from "@/lib/store";
import { CopyButton } from "./copy-button";
import { download } from "./download";

const amountNotes = {
  within: null,
  unknown: "Look for the amount on the official page.",
  larger: "More than you need. It is for a whole project, which partners often share.",
  smaller: "Less than you need.",
};

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

function OfficialLink({ grant }: { grant: GrantSummary }) {
  if (!/^https?:\/\//i.test(grant.portalUrl)) return <p>No official link is published.</p>;
  return (
    <a
      href={grant.portalUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="btn"
    >
      Open the official page
    </a>
  );
}

/** One that has left the list since the match. */
function Gone({ title }: { title: string }) {
  return (
    <li className="border-2 border-dashed border-line p-5 break-words text-muted">
      <p className="font-medium">{title}</p>
      <p className="text-sm">This grant has closed since.</p>
    </li>
  );
}

/** Where a grant opens: in the same side window, or on its own page. */
type GrantHref = (id: string) => string;

/** Beside the grant's title, which screen readers hear with it. */
function DetailsLink({ grant, href }: { grant: GrantSummary; href: GrantHref }) {
  return (
    <Link
      href={href(grant.id)}
      prefetch={false}
      // The side window scrolls by itself.
      scroll={!href(grant.id).startsWith("/match/")}
      className="btn"
    >
      See details<span className="sr-only">: {grant.title}</span>
    </Link>
  );
}

function Match({
  item,
  grant,
  profile,
  grantHref,
  now,
}: {
  item: Suggestion;
  grant: GrantSummary;
  profile: Profile;
  grantHref: GrantHref;
  now: Date;
}) {
  const { minContributionEur: min, maxContributionEur: max } = grant;
  const amountNote = amountNotes[amountFit(profile.funding, min, max)];
  const deadline = nextDeadline(grant, now);
  const note = entryNote(grant, now);
  const { hint } = item;
  return (
    <li className="break-words">
      <div className={`relative isolate overflow-hidden p-5 pl-10 @lg:p-7 @lg:pl-12 ${paperOf(grant)}`}>
        <Engraving id={grant.id} />
        <span aria-hidden="true" className="foil" />
        <p className="stamp mb-5 text-lg">{item.fit === "good" ? "Good fit" : "Partial fit"}</p>
        <h3 className="max-w-[30ch] text-2xl leading-tight tracking-tight">{grant.title}</h3>
        <p className="mt-3 text-sm">
          {programmeName(grant.programmeId)}, {kindLabels[grant.kind]}
        </p>
      </div>
      <div className="sheet p-5 @lg:p-7">
      {note && <p className="mt-3 bg-quiet p-3 font-medium">{note}</p>}
      <dl className="mt-4 grid gap-4 @lg:grid-cols-2">
        <div className="@lg:col-span-2">
          <Fact label="Why">{item.why}</Fact>
        </div>
        <Fact label="Funding per project">
          <span className="font-medium">{formatFunding(min, max)}</span>
          {amountNote && <span className="block text-sm">{amountNote}</span>}
        </Fact>
        <Fact label={grant.continuous ? "Final date" : "Next deadline"}>
          <span className="font-medium">{deadline ? formatDate(deadline) : notPublished}</span>
          {grant.continuous && (
            <span className="block text-sm">Continuous, check cut-off dates</span>
          )}
        </Fact>
        <div className="@lg:col-span-2">
          <Fact label="Can you apply?">
            {item.canApply === "yes" ? (
              <>
                <p>
                  Your country seems to be included, because of this passage. Check the other
                  conditions too:
                </p>
                <Passage quote={item.quote} under={item.under} />
              </>
            ) : (
              <p>
                {hint && `${hint} `}
                {hint ? "The text has no clear passage about it" : "Not clear from the text"}. Check
                who may apply on the official page.
              </p>
            )}
          </Fact>
        </div>
        {item.watchOut && (
          <div className="@lg:col-span-2">
            <Fact label="Watch out">{item.watchOut}</Fact>
          </div>
        )}
        <div className="@lg:col-span-2">
          <Fact label="Next step">
            <span className="font-medium">{item.nextStep}</span>
          </Fact>
        </div>
      </dl>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <DetailsLink grant={grant} href={grantHref} />
        <OfficialLink grant={grant} />
      </div>
      </div>
    </li>
  );
}

function Result({
  result,
  grants,
  titles,
  profile,
  grantHref,
  now,
}: {
  result: MatchResult;
  grants: Map<string, GrantSummary>;
  titles: Record<string, string>;
  profile: Profile;
  grantHref: GrantHref;
  now: Date;
}) {
  const { suggestions, excluded, others, looked, read, simpler } = result;
  const groups = (["good", "partial"] as const)
    .map((fit) => ({ fit, items: suggestions.filter((item) => item.fit === fit) }))
    .filter(({ items }) => items.length > 0);
  return (
    <>
      <p className="mt-2 max-w-[60ch] text-sm text-muted">
        The AI looked at {looked} current grants and read {read} of them in full.
        {simpler && " The stronger AI was not available, so the everyday one chose."}
      </p>
      {suggestions.length === 0 ? (
        <p className={`mt-4 ${notice}`}>
          No current grant fits this idea. You can describe it in another way, or try again when
          there are new grants.
        </p>
      ) : (
        groups.map(({ fit, items }) => (
          <section key={fit} aria-labelledby={`${fit}-fits`} className="mt-10 max-w-4xl">
            <h2 id={`${fit}-fits`} className="text-3xl leading-none tracking-tight">
              {fit === "good" ? "Good fits" : "Partial fits"} ({items.length})
            </h2>
            {fit === "partial" && (
              <p className="mt-1 text-sm text-muted">
                You may have to adapt the idea or find partners.
              </p>
            )}
            <ol className="mt-5 space-y-6">
              {items.map((item) => {
                const grant = grants.get(item.grantId);
                if (!grant) return <Gone key={item.grantId} title={titles[item.grantId] ?? item.grantId} />;
                return (
                  <Match
                    key={item.grantId}
                    item={item}
                    grant={grant}
                    profile={profile}
                    grantHref={grantHref}
                    now={now}
                  />
                );
              })}
            </ol>
          </section>
        ))
      )}
      {excluded.length > 0 && (
        <section aria-labelledby="excluded" className="mt-8 max-w-3xl">
          <h2 id="excluded" className="text-3xl leading-none tracking-tight">
            They fit the idea, but you cannot apply
          </h2>
          <ul className="mt-5 space-y-6">
            {excluded.map(({ grantId, quote, under }) => {
              const grant = grants.get(grantId);
              return (
                grant && (
                  <li key={grantId} className="break-words">
                    <p className="font-medium">{grant.title}</p>
                    <Passage quote={quote} under={under} />
                    <div className="mt-2">
                      <DetailsLink grant={grant} href={grantHref} />
                    </div>
                  </li>
                )
              );
            })}
          </ul>
        </section>
      )}
      {others.length > 0 && (
        <details className="mt-8 max-w-3xl">
          <summary className="btn">
            Read, but not suggested ({others.length})
          </summary>
          <ul className="mt-2">
            {others.map((grantId) => {
              const grant = grants.get(grantId);
              return (
                grant && (
                  <li
                    key={grantId}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line py-3 break-words"
                  >
                    <p className="min-w-0 flex-1 basis-56">{grant.title}</p>
                    <DetailsLink grant={grant} href={grantHref} />
                  </li>
                )
              );
            })}
          </ul>
        </details>
      )}
    </>
  );
}

/** A saved idea with its grants, for its own page and for the side window. */
export function IdeaDetails({
  idea,
  grants: all,
  inPanel = false,
  grantHref,
  now,
}: {
  idea: Idea;
  grants: GrantSummary[];
  inPanel?: boolean;
  grantHref: GrantHref;
  now: Date;
}) {
  const router = useRouter();
  const { id, profile, result, titles } = idea;
  const grants = new Map(all.map((grant) => [grant.id, grant]));
  const file = () => matchMarkdown(idea, grants, now);
  const Title = inPanel ? "h2" : "h1";

  return (
    <>
      <Title className={inPanel ? "text-4xl leading-none tracking-tighter" : "giant mt-6"}>Grants for an idea</Title>
      <details className="mt-4 max-w-3xl break-words">
        <summary className="btn">{profile.sector}: what you wrote</summary>
        <dl className="mt-3 grid gap-3 @lg:grid-cols-2">
          {profileFacts(profile).map(([label, value]) => (
            <Fact key={label} label={label}>
              {value}
            </Fact>
          ))}
        </dl>
        <p className="mt-3 max-w-[60ch] whitespace-pre-line">{profile.description}</p>
      </details>
      <p className="mt-6 max-w-[60ch] font-medium">{warning}</p>
      {idea.imported && (
        <p className="mt-2 max-w-[60ch] text-sm text-muted">
          {importedNote}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn"
          onClick={() => download("eu-grants-for-an-idea.md", "text/markdown", file())}
        >
          Download
        </button>
        <CopyButton text={file()} />
      </div>
      <Result
        result={result}
        grants={grants}
        titles={titles}
        profile={profile}
        grantHref={grantHref}
        now={now}
      />
      <div className="mt-10 flex max-w-3xl flex-wrap items-center gap-3 border-t border-line pt-4">
        <Link href={`/match/?from=${id}`} className="btn">
          Change and match again
        </Link>
        <details>
          <summary className="btn">Delete this idea</summary>
          <button
            type="button"
            className="btn mt-2"
            onClick={() => {
              deleteIdea(id);
              router.push("/match/", { scroll: false });
            }}
          >
            Yes, delete it from this browser
          </button>
        </details>
      </div>
    </>
  );
}
