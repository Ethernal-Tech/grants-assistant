import type { ReactNode } from "react";
import { AiForm, notice } from "@/components/ai-form";
import { Passage } from "@/components/passage";
import { problems, problemText } from "@/lib/ai/problems";
import {
  summarise,
  summarySchema,
  type Quoted,
  type SummaryContent,
} from "@/lib/ai/summary";
import { formatDate, formatFunding } from "@/lib/grants/format";
import { todayInBrussels } from "@/lib/grants/live";
import type { Grant } from "@/lib/grants/types";
import { saveWritten, useWritten } from "@/lib/written";
import { Section } from "./section";

/** Not "the text does not say": the AI may have missed it. */
const notSaid = "The AI found nothing about this in the text.";

function Statement({ item }: { item: Quoted }) {
  return (
    <>
      <p>{item.text}</p>
      <Passage quote={item.quote} under={item.under} />
    </>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-7">
      <h3 className="text-2xl tracking-tight">{title}</h3>
      <div className="mt-1 space-y-2">{children}</div>
    </div>
  );
}

function Content({ content, grant }: { content: SummaryContent; grant: Grant }) {
  const { minContributionEur: min, maxContributionEur: max } = grant;
  const published = min !== null || max !== null;
  // The portal's own figure wins over whatever the model read.
  let amount = notSaid;
  if (published) amount = `${formatFunding(min, max)} for one project (from the EU portal)`;
  else if (content.amount) amount = `${content.amount} (read by AI from the text)`;

  return (
    <>
      <Part title="What it funds">
        <p>{content.funds}</p>
      </Part>
      <Part title="Who can apply">
        {content.whoCanApply ? <Statement item={content.whoCanApply} /> : <p>{notSaid}</p>}
      </Part>
      <Part title="Applicants from outside the EU">
        {content.outsideEu ? <Statement item={content.outsideEu} /> : <p>{notSaid}</p>}
      </Part>
      <Part title="Money and duration">
        <p>Amount: {amount}</p>
        <p>Costs covered: {content.costs ?? notSaid}</p>
        <p>Duration: {content.duration ?? notSaid}</p>
      </Part>
      <Part title="Main conditions">
        {content.conditions.length === 0 ? (
          <p>{notSaid}</p>
        ) : (
          <ul className="space-y-4">
            {content.conditions.map((item, i) => (
              <li key={i}>
                <Statement item={item} />
              </li>
            ))}
          </ul>
        )}
      </Part>
      {content.unclear.length > 0 && (
        <Part title="Unclear or missing in the text">
          <ul className="list-disc space-y-1 pl-5">
            {content.unclear.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </Part>
      )}
    </>
  );
}

/** What the AI made of the grant. */
export function Summary({ grant, version, hasKey }: { grant: Grant; version: string; hasKey: boolean }) {
  const name = `summary:${grant.id}`;
  const written = useWritten(name, summarySchema, version);
  const canAsk = hasKey && (!written || written.outdated);
  if (!written && !canAsk) return null;

  async function ask(key: string) {
    const answer = await summarise(key, grant);
    if (!answer.ok) return problemText(answer);
    return saveWritten(name, version, answer.data, new Date()) ? null : problems.storage;
  }

  return (
    <Section id="summary" title="In plain language">
      <div className="space-y-6">
        {canAsk && (
          <AiForm
            question="summary"
            name={name}
            label={written ? "Write a new summary" : "Summarise in plain language"}
            waitingText="Reading the grant… this can take up to a minute"
            ask={ask}
          />
        )}
        {written && (
          <div className="sheet max-w-[70ch] p-5 sm:p-8">
            <p className="font-medium">Written by AI. Check the official page before you decide.</p>
            <p className="text-sm text-muted">
              Written on {formatDate(todayInBrussels(written.writtenAt))}
            </p>
            {written.outdated && (
              <p className={`mt-4 ${notice}`}>
                This summary is outdated. The official text, or the way the page asks, has changed
                since.
              </p>
            )}
            <Content content={written.content} grant={grant} />
          </div>
        )}
      </div>
    </Section>
  );
}

