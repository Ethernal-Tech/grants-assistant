import Link from "next/link";
import { AiForm, notice } from "@/components/ai-form";
import { Passage } from "@/components/passage";
import { ideasSchema, suggestIdeas, type VentureIdea } from "@/lib/ai/ideas";
import { problems, problemText } from "@/lib/ai/problems";
import { formatDate } from "@/lib/grants/format";
import { todayInBrussels } from "@/lib/grants/live";
import type { Grant } from "@/lib/grants/types";
import { saveWritten, useWritten } from "@/lib/written";
import { Section } from "./section";

export const ideasName = (grantId: string) => `ideas:${grantId}`;

/** With the time, because later ideas take the same places. The page "Match your idea" reads it. */
const startFrom = (grantId: string, i: number, writtenAt: Date) =>
  `/match/?${new URLSearchParams({ start: grantId, n: `${i + 1}`, v: `${writtenAt.getTime()}` })}`;

function Idea({ idea, id, href }: { idea: VentureIdea; id: string; href: string | null }) {
  return (
    <li className="sheet p-5 sm:p-8">
      <h3 id={id} className="text-3xl leading-none tracking-tight">
        {idea.name}
      </h3>
      <p className="mt-2 text-sm text-muted">{idea.sector}</p>
      <p className="mt-3">{idea.description}</p>
      <dl className="mt-3 space-y-3">
        {[
          ["Who would pay", idea.customer],
          ["Hardest part", idea.hardest],
          ["Why it fits this grant", idea.fits],
        ].map(
          ([label, text]) =>
            text && (
              <div key={label}>
                <dt className="font-semibold">{label}</dt>
                <dd>{text}</dd>
              </div>
            ),
        )}
      </dl>
      <Passage quote={idea.quote} under={idea.under} />
      {href && (
        <Link href={href} aria-describedby={id} className="btn btn-primary mt-5">
          Start from this idea
        </Link>
      )}
    </li>
  );
}

/** Ventures the grant could pay for. */
export function Ideas({
  grant,
  version,
  hasKey,
  tooLate,
}: {
  grant: Grant;
  version: string;
  hasKey: boolean;
  tooLate: string | null;
}) {
  const name = ideasName(grant.id);
  const written = useWritten(name, ideasSchema, version);
  const canAsk = hasKey && !tooLate && (!written || written.outdated);
  if (!written && !canAsk) return null;

  async function ask(key: string) {
    const answer = await suggestIdeas(key, grant);
    if (!answer.ok) return problemText(answer);
    return saveWritten(name, version, answer.data, new Date()) ? null : problems.storage;
  }

  return (
    <Section id="ideas" title="Ideas for this grant">
      <div className="space-y-6">
        {canAsk && (
          <AiForm
            question="ideas"
            name={name}
            label={written ? "Suggest new ideas" : "Suggest venture ideas"}
            waitingText="Reading the grant… this can take up to a minute"
            ask={ask}
          >
            {!written && (
              <p className="mb-4 max-w-[55ch]">
                The AI reads this grant and suggests up to four products that it could pay for. It
                does not check whether your company may apply. It uses one AI request, or a few when
                Google is overloaded.
              </p>
            )}
          </AiForm>
        )}
        {written && tooLate && <p className={notice}>{tooLate}</p>}
        {written && (
          <div className="max-w-[70ch] space-y-4">
            <p className="text-sm text-muted">
              Written by AI on {formatDate(todayInBrussels(written.writtenAt))}, from the official
              text. Nobody checked whether such a product exists already, or whether you may apply.
            </p>
            {written.outdated && (
              <p className={notice}>
                These ideas are outdated. The official text, or the way the page asks, has changed
                since.
              </p>
            )}
            {written.content.ideas.length === 0 ? (
              <div className="sheet p-5 sm:p-8">
                <p className="font-medium">The AI found no venture that this grant would pay for.</p>
                <p className="mt-2">{written.content.notForStartups}</p>
              </div>
            ) : (
              <ul aria-label="Ideas" className="space-y-4 break-words">
                {written.content.ideas.map((idea, i) => (
                  <Idea
                    key={i}
                    idea={idea}
                    id={`idea-${i + 1}`}
                    href={tooLate ? null : startFrom(grant.id, i, written.writtenAt)}
                  />
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Section>
  );
}
