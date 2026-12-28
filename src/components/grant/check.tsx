import Link from "next/link";
import { useState } from "react";
import { AiForm, notice } from "@/components/ai-form";
import { control, Field } from "@/components/field";
import { Passage } from "@/components/passage";
import { checkSchema, checkVersion, runCheck, type CheckedCondition } from "@/lib/ai/check";
import { problems, problemText } from "@/lib/ai/problems";
import { formatDate } from "@/lib/grants/format";
import { todayInBrussels } from "@/lib/grants/live";
import type { Grant } from "@/lib/grants/types";
import { useIdeas, type Idea } from "@/lib/store";
import { checkName, saveWritten, useEntries, useWritten } from "@/lib/written";
import { Section } from "./section";

const answers = {
  "not met": { color: "text-[#ad1018]", label: "Not met" },
  unclear: { color: "text-[#6a4500]", label: "Not clear" },
  met: { color: "text-[#0e6434]", label: "Met" },
};

function Condition({ item }: { item: CheckedCondition }) {
  const { color, label } = answers[item.answer];
  return (
    <li className="border-t border-line py-6">
      <p className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <span className="w-32 shrink-0">
          <span className={`stamp ${color}`}>{label}</span>
        </span>
        <span className="min-w-0 flex-1 basis-56 text-lg leading-snug font-medium">{item.condition}</span>
      </p>
      {item.applicantSays && <p className="mt-2 text-sm">You wrote: “{item.applicantSays}”</p>}
      {item.note && <p className="mt-2">{item.note}</p>}
      {item.answer === "unclear" && !item.note && item.quote && (
        <p className="mt-2">What you wrote does not settle this.</p>
      )}
      <Passage quote={item.quote} under={item.under} />
    </li>
  );
}

/** Counted in code. It never says that somebody may apply: conditions can be in the documents. */
function verdict(conditions: CheckedCondition[]): string {
  const count = (answer: CheckedCondition["answer"]) =>
    conditions.filter((item) => item.answer === answer).length;
  const [no, open, met] = [count("not met"), count("unclear"), count("met")];
  if (no > 0) {
    return `You do not meet ${no === 1 ? "one condition" : `${no} conditions`}, as the idea is described now.`;
  }
  if (open > 0) return `Nothing rules you out so far. ${met} met, ${open} still to find out.`;
  return "You meet every condition that the AI found.";
}

interface Props {
  grant: Grant;
  hasKey: boolean;
  /** Why nobody can apply any more. */
  tooLate: string | null;
}

function CheckOf({ grant, idea, hasKey, tooLate }: Props & { idea: Idea }) {
  const name = checkName(idea.id, grant.id);
  const version = checkVersion(idea.profile, grant);
  const written = useWritten(name, checkSchema, version);

  async function ask(key: string) {
    const answer = await runCheck(key, idea.profile, grant);
    if (!answer.ok) return problemText(answer);
    return saveWritten(name, version, answer.data, new Date()) ? null : problems.storage;
  }

  return (
    <div className="space-y-6">
      {hasKey && !tooLate && (!written || written.outdated) && (
        <AiForm
          question="check"
          name={name}
          label={written ? "Check again" : "Check every condition"}
          waitingText="Reading the conditions… this can take up to a minute"
          ask={ask}
        >
          {!written && (
            <p className="mb-4 max-w-[55ch]">
              The AI compares every condition in the official text with what you wrote, and shows the
              passages. It uses one AI request, or a few when Google is overloaded.
            </p>
          )}
        </AiForm>
      )}
      {written && tooLate && <p className={notice}>{tooLate}</p>}
      {written && (
        <div className="sheet max-w-[70ch] p-5 sm:p-8">
          <p className="max-w-[24ch] text-3xl leading-tight font-semibold tracking-tight">{verdict(written.content.conditions)}</p>
          <p className="mt-2 text-sm text-muted">
            Written by AI on {formatDate(todayInBrussels(written.writtenAt))}, from the official text
            {grant.documents.length > 0 && ", not from the documents below"}. More conditions can be
            on the official page. Check them before you decide.
          </p>
          {written.outdated && (
            <p className={`mt-4 ${notice}`}>
              This check is outdated. The official text, or the way the page checks, has changed
              since.
            </p>
          )}
          <ul aria-label="Conditions" className="mt-4 break-words">
            {written.content.conditions.map((item, i) => (
              <Condition key={i} item={item} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Which conditions of the grant an idea meets. */
export function EligibilityCheck({ idea, ...props }: Props & { /** Without one, the reader chooses. */ idea?: Idea }) {
  const ideas = useIdeas();
  const [chosen, setChosen] = useState("");
  const shown = idea ?? ideas.find(({ id }) => id === chosen);
  const entries = useEntries();
  const canAsk = props.hasKey && !props.tooLate;
  // Without a new question, only the checks that are already there.
  const choices = (idea ? [idea] : ideas).filter(
    ({ id }) => canAsk || entries[checkName(id, props.grant.id)],
  );
  if (!canAsk && choices.length === 0) return null;

  return (
    <Section id="check" title="Can you apply?">
      {!idea && choices.length === 0 && (
        <div>
          <p className="mb-3 max-w-[55ch]">
            Describe your idea first. Then the AI can check every condition of this grant for it.
          </p>
          <Link href="/match/" className="btn">
            Describe your idea
          </Link>
        </div>
      )}
      {!idea && choices.length > 0 && (
        <div className="mb-6 max-w-[55ch]">
          <Field id="check-idea" label={canAsk ? "Check it for your idea" : "Checks of your ideas"}>
            <select
              id="check-idea"
              value={chosen}
              onChange={(event) => setChosen(event.target.value)}
              className={control}
            >
              <option value="">Choose one</option>
              {choices.map(({ id, profile }) => (
                <option key={id} value={id}>
                  {`${profile.sector}: ${profile.description}`.slice(0, 80)}
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}
      {shown && <CheckOf key={shown.id} idea={shown} {...props} />}
    </Section>
  );
}
