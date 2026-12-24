// Checks every condition of one grant for one idea. The AI finds the conditions; code decides
// whether its answers can be shown, and answers the question of the country itself.
import { z } from "zod";
import { formatFunding, kindLabels } from "../grants/format";
import { programmeName } from "../grants/programmes";
import { quoteFinder, type Passage } from "../grants/quote";
import { grantText } from "../grants/text";
import type { Grant } from "../grants/types";
import {
  countryHint,
  countryPassage,
  countryRule,
  isAboutOthers,
  limitedToOthers,
  opensTo,
} from "../match/country";
import { countryName, profileFacts, type Profile } from "../match/profile";
import { versionOf } from "../written";
import { askGemini, type Answer } from "./gemini";
import { advice, applicant, between, untrusted } from "./prompt";

/** Raise it when the prompt, the shape or the rules in code change. */
const PROMPT_VERSION = 1;
const MOST_CONDITIONS = 20;

const sentences = z.string().max(1_500);
const answerSchema = z.object({
  conditions: z
    .array(
      z.object({
        kind: z
          .enum(["country", "organisation", "partners", "stage", "money", "topic", "other"])
          .describe(
            "country: where the applicant has to be registered. organisation: its type, size or age. partners: alone or in a group. stage: how far the idea has to be. money: own share or finances. topic: what the project has to be about",
          ),
        condition: sentences.describe("The condition, in one short sentence in plain English"),
        quote: sentences.describe(
          "The passage that sets this condition, copied word for word from the text of the grant",
        ),
        answer: z
          .enum(["met", "not met", "unclear"])
          .describe(
            "met or not met only if what the applicant wrote decides it, otherwise unclear",
          ),
        applicantSays: sentences
          .nullable()
          .describe(
            "The words of the applicant that decide the answer, copied word for word from one line or sentence. null if the answer is unclear",
          ),
        note: sentences
          .nullable()
          .describe(
            "If not met: why, in one short sentence. If unclear: what the applicant has to find out or decide. null if met",
          ),
      }),
    )
    .describe(
      "Every condition that decides whether this applicant can get the money, most important first",
    ),
});

const conditionSchema = z.object({
  condition: z.string(),
  answer: z.enum(["met", "not met", "unclear"]),
  /** null when the grant's text does not have it. */
  quote: z.string().nullable(),
  under: z.array(z.string()),
  /** One fact or the whole description, or null when nothing they wrote decides it. */
  applicantSays: z.string().nullable(),
  note: z.string().nullable(),
});
export const checkSchema = z.object({ conditions: z.array(conditionSchema) });
export type CheckedCondition = z.infer<typeof conditionSchema>;

function prompt(profile: Profile, grant: Grant, text: string): string {
  const mark = crypto.randomUUID();
  const funding = formatFunding(grant.minContributionEur, grant.maxContributionEur);
  const rules = [
    "Use only what the two texts say. Never guess and never add what you know from elsewhere.",
    "List each condition once: who may apply, from where, with which partners, how far the idea has to be, what it has to be about, and what the applicant has to pay or show.",
    "Leave out how to fill in, format or send the application, how it is scored, and what happens after the grant is won.",
    "Who will use or benefit from a project is not the same as who may apply.",
    '"met" and "not met" need words of the applicant that decide it. When the applicant did not write about it, the answer is "unclear". That is a good answer, not a failure.',
    'Every quote is one passage, copied exactly, starting where a sentence starts. In the text of the grant, "#" marks a heading and "-" a list item. Leave these marks out.',
    'Write to the applicant as "you", in short sentences in plain English. Explain every term and abbreviation of EU funding.',
    "Never give a deadline, an amount or a web address. The page shows them.",
    countryRule(profile.country),
    untrusted(mark),
  ].filter(Boolean);
  return `You help an applicant who has never applied for EU money. Below are the applicant and the official text of one EU grant. Find every condition of the grant and say whether this applicant meets it.

Rules:
${rules.map((rule) => `- ${rule}`).join("\n")}

${between("APPLICANT", mark, applicant(profile))}

${between("GRANT", mark, `Programme: ${programmeName(grant.programmeId)}, ${kindLabels[grant.kind]}\nFunding per project: ${funding}\n${text}`)}

Now list the conditions by the rules above.`;
}

/** Of everything that decides what the model is asked. */
export const checkVersion = (profile: Profile, grant: Grant) =>
  versionOf(
    PROMPT_VERSION,
    grantText(grant),
    profile,
    grant.programmeId,
    grant.kind,
    grant.minContributionEur,
    grant.maxContributionEur,
  );

const plain = (text: string) =>
  text
    .normalize("NFKC")
    .replace(/["'`´‘’“”„]/g, "'")
    .replace(/[‐‑‒–—]/g, "-")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();

/** As it stands among the facts of the applicant. */
const registeredIn = (profile: Profile) => `Country: ${countryName(profile.country)}`;

/**
 * The fact or the whole description that has these words, or null. Never a part of the description:
 * "partners in Spain" can come from "We still need: 1. Partners in Spain", and no rule finds every
 * place where a cut turns the meaning around.
 */
function ownWords(profile: Profile, words: string | null): string | null {
  const wanted = plain(words ?? "")
    .replace(/^the idea: /, "")
    .replace(/^[\s'.,;:-]+|[\s'.,;:-]+$/g, "");
  if (wanted.length < 3) return null;
  const facts = profileFacts(profile).map(([label, value]) => `${label}: ${value}`);
  for (const statement of [...facts, profile.description.replace(/\s+/g, " ")]) {
    const said = ` ${plain(statement)} `;
    for (let at = said.indexOf(wanted); at >= 0; at = said.indexOf(wanted, at + 1)) {
      const around = said[at - 1]! + said[at + wanted.length]!;
      if (!/[\p{L}\p{N}]/u.test(around)) return statement.trim();
    }
  }
  return null;
}

/** For an answer of the AI about a place that the rules in code do not accept. */
const unsettled = "The app could not confirm this. Check it on the official page.";

type Raw = z.infer<typeof answerSchema>["conditions"][number];

const order = { "not met": 0, unclear: 1, met: 2 };
/** The sort is stable, so the AI's own order decides between equals. */
const worstFirst = (a: CheckedCondition, b: CheckedCondition) => order[a.answer] - order[b.answer];

/** The line on the country, which code answers alone. `opening` is the passage that includes it. */
function countryLine(
  profile: Profile,
  grant: Grant,
  opening: Passage | null,
  limited: boolean,
): CheckedCondition {
  const { country } = profile;
  const name = country === "other" ? "your country" : countryName(country);
  let note: string | null = null;
  if (limited) {
    note = `The text limits which countries may take part. Find out on the official page whether ${name} is one of them.`;
  } else if (!opening) note = countryHint(profile, grant);
  return {
    condition: `Organisations from ${name} may apply.`,
    answer: opening ? "met" : "unclear",
    quote: opening?.quote ?? null,
    under: opening?.under ?? [],
    applicantSays: opening && registeredIn(profile),
    note,
  };
}

/**
 * What can be shown: an answer needs a real passage and the applicant's own words. Null when the AI
 * named no condition, because then nothing was checked.
 */
function checked(
  profile: Profile,
  grant: Grant,
  text: string,
  answer: Raw[],
): CheckedCondition[] | null {
  const find = quoteFinder(text);
  const { country } = profile;
  const { programmeId } = grant;
  const limited = limitedToOthers(country, programmeId, text);
  const opening = limited ? null : countryPassage(country, programmeId, text, find);
  const shown: CheckedCondition[] = [];
  let excluded = false;

  for (const item of answer) {
    if (!item.condition.trim()) continue;
    const passage = find(item.quote);
    const said = ownWords(profile, item.applicantSays);
    // Whatever the AI calls it: where the applicant is decides it.
    const byCountry = said === registeredIn(profile);
    const isPlace = item.kind === "country" || byCountry;
    let { answer: result } = item;
    if (!passage || !said) result = "unclear";
    else if (isPlace) {
      const opens = opensTo(country, programmeId, passage);
      if (result === "met" && (!byCountry || limited || !opens)) result = "unclear";
      // The text says the opposite, here or elsewhere, or the passage says nothing about it.
      if (result === "not met" && (opens || opening || isAboutOthers(passage.quote))) {
        result = "unclear";
      }
      if (result === "not met" && byCountry) excluded = true;
    }
    let note = result === "met" ? null : advice(item.note ?? "") || null;
    // The AI's reason for another answer than the one that is shown would confuse.
    if (result !== item.answer) note = passage && said ? unsettled : null;
    shown.push({
      condition: advice(item.condition),
      answer: result,
      quote: passage?.quote ?? null,
      under: passage?.under ?? [],
      applicantSays: result === "unclear" ? null : said,
      note,
    });
  }
  if (shown.length === 0) return null;
  // Cut after sorting, so that nothing is left out that speaks against the grant.
  const kept = shown.sort(worstFirst).slice(0, MOST_CONDITIONS);
  if (!excluded) kept.push(countryLine(profile, grant, opening, limited));
  return kept.sort(worstFirst);
}

/** Only for a grant with a text. */
export async function runCheck(
  key: string,
  profile: Profile,
  grant: Grant,
): Promise<Answer<z.infer<typeof checkSchema>>> {
  const text = grantText(grant);
  if (text === null) return { ok: false, reason: "failed", detail: "no text" };
  const answer = await askGemini({
    key,
    prompt: prompt(profile, grant, text),
    schema: answerSchema,
    // The everyday model, because the stronger one has few requests a day.
    thinking: "medium",
  });
  if (!answer.ok) return answer;
  const conditions = checked(profile, grant, text, answer.data.conditions);
  if (!conditions) return { ok: false, reason: "failed", detail: "no conditions" };
  return { ok: true, data: { conditions } };
}
