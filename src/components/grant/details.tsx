"use client";

import { useEffect, useMemo } from "react";
import { Allowance } from "@/components/allowance";
import { KeyForm } from "@/components/key-form";
import { Engraving } from "@/components/note";
import { useGrant } from "@/components/use-grants";
import { ideasVersion } from "@/lib/ai/ideas";
import { summaryVersion } from "@/lib/ai/summary";
import type { GrantSummary } from "@/lib/data";
import { areaText } from "@/lib/grants/areas";
import { kindLabels } from "@/lib/grants/format";
import { entryNote } from "@/lib/grants/live";
import { programmeName } from "@/lib/grants/programmes";
import { forReading } from "@/lib/grants/reading";
import { grantText } from "@/lib/grants/text";
import type { Grant } from "@/lib/grants/types";
import { paperOf } from "@/lib/notes/engraving";
import { useKey, type Idea } from "@/lib/store";
import { EligibilityCheck } from "./check";
import { Facts, isWebUrl } from "./facts";
import { Ideas } from "./ideas";
import { Section } from "./section";
import { Summary } from "./summary";

/** HTML that the refresh has already sanitised. */
function Text({ html, missing }: { html: string; missing: string }) {
  if (!html) return <p className="max-w-[55ch] text-muted">{missing}</p>;
  return <div className="grant-text" dangerouslySetInnerHTML={{ __html: forReading(html) }} />;
}

/** Everything that the AI can do with the grant. */
function AiParts({ grant, idea, now }: { grant: Grant; idea?: Idea; now: Date }) {
  const key = useKey();
  const versions = useMemo(
    () => ({ summary: summaryVersion(grant), ideas: ideasVersion(grant) }),
    [grant],
  );
  const hasText = useMemo(() => grantText(grant) !== null, [grant]);
  const tooLate = entryNote(grant, now);
  const hasKey = key !== null;

  if (!hasText) {
    return (
      <Section id="ai" title="AI help">
        <p className="max-w-[55ch] text-muted">
          The portal has no text for this grant, only documents, so the AI has nothing to read.
        </p>
      </Section>
    );
  }
  return (
    <>
      <Section id="ai" title="AI help">
        {key ? (
          <Allowance usageKey={key} />
        ) : (
          <>
            <p className="max-w-[55ch]">
              With your own Gemini key, the AI can check whether you can apply, explain this grant in
              plain language, and suggest ideas for it.
            </p>
            <details className="mt-3">
              <summary className="btn">Add your Gemini key</summary>
              <div className="sheet mt-4 p-5 sm:p-8">
                <KeyForm />
              </div>
            </details>
          </>
        )}
      </Section>
      <EligibilityCheck grant={grant} idea={idea} hasKey={hasKey} tooLate={tooLate} />
      <Summary grant={grant} version={versions.summary} hasKey={hasKey} />
      {/* Whoever comes from an idea has one. */}
      {!idea && <Ideas grant={grant} version={versions.ideas} hasKey={hasKey} tooLate={tooLate} />}
    </>
  );
}

/** Everything about one grant, for its own page and for the side window. */
export function GrantDetails({
  id,
  summary,
  idea,
  inPanel = false,
  now,
}: {
  id: string;
  /** From the list. Missing when the grant has left it. */
  summary: GrantSummary | undefined;
  /** The idea it was opened from. */
  idea?: Idea;
  inPanel?: boolean;
  now: Date;
}) {
  const grant = useGrant(id);
  const Title = inPanel ? "h2" : "h1";
  const title = grant && grant !== "failed" ? grant.title : null;
  useEffect(() => {
    if (title && !inPanel) document.title = `${title} | Grants Assistant`;
  }, [title, inPanel]);

  if (grant === null) return <p role="status">Loading the grant…</p>;
  if (grant === "failed") {
    return (
      <>
        <Title className="text-2xl">Grant not found</Title>
        <p className="mt-2 max-w-[55ch] text-muted">
          It may have closed since, or your connection failed. Reload the page, or choose another
          grant.
        </p>
      </>
    );
  }
  const about = areaText(summary?.areas ?? null);
  const alsoDocuments = grant.documents.length > 0 ? " and in the documents below" : "";

  return (
    <article className="break-words">
      {/* The note itself, large. */}
      <header className={`relative isolate overflow-hidden p-5 pl-10 @3xl:p-10 @3xl:pl-16 ${paperOf(grant)}`}>
        <Engraving id={grant.id} large />
        <span aria-hidden="true" className="foil" />
        <p className="text-sm font-medium">
          {kindLabels[grant.kind]}, {programmeName(grant.programmeId)}
        </p>
        <Title
          className={`mt-3 max-w-[24ch] leading-[1.04] tracking-tighter ${
            inPanel || grant.title.length > 110 ? "text-3xl @3xl:text-4xl" : "text-4xl @3xl:text-6xl"
          }`}
        >
          {grant.title}
        </Title>
        {grant.callTitle && grant.callTitle !== grant.title && (
          <p className="mt-4 max-w-[60ch]">Part of: {grant.callTitle}</p>
        )}
        {about && <p className="mt-2 max-w-[60ch]">{about}</p>}
        <Facts grant={grant} cancelled={summary?.cancelled ?? false} now={now} />
        <p className="figures mt-8 text-sm tracking-wider">Reference: {grant.identifier}</p>
      </header>
      <AiParts grant={grant} idea={idea} now={now} />

      <Section id="grant-description" title="Description">
        <Text
          html={grant.descriptionHtml}
          missing={`No description is shown here. Look for it on the official page${alsoDocuments}.`}
        />
      </Section>
      <Section id="grant-conditions" title="Conditions">
        <Text
          html={grant.conditionsHtml}
          missing={
            grant.kind === "eit"
              ? "EIT does not list conditions separately. Look in the description above and on the official page."
              : `No conditions are shown here. Check who can apply on the official page${alsoDocuments}.`
          }
        />
      </Section>
      <Section id="grant-documents" title="Documents">
        {grant.documents.length === 0 ? (
          <p className="max-w-[55ch] text-muted">
            No separate documents are listed. Look for links in the text above and on the official
            page.
          </p>
        ) : (
          <ul className="max-w-[55ch] space-y-2">
            {grant.documents.map(({ title, url }, i) => (
              <li key={i}>
                {isWebUrl(url) ? (
                  <a href={url} target="_blank" rel="noopener noreferrer" className="btn">
                    {title}
                  </a>
                ) : (
                  <p className="py-2">
                    {title} <span className="text-muted">(no usable link)</span>
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </article>
  );
}
