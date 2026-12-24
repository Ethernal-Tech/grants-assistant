// Finds grants for an idea, in the browser and with the visitor's own key.
import { z } from "zod";
import { formatFunding, kindLabels } from "../grants/format";
import { entryClosed, isLive } from "../grants/live";
import { programmeName } from "../grants/programmes";
import { quoteFinder } from "../grants/quote";
import { isGrantId, loadGrant, type GrantSummary } from "../data";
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
import { amountFit, fundings, type Profile } from "../match/profile";
import { askGemini, type Answer, type NoAnswer } from "./gemini";
import { everydayModel, strongerModel } from "./models";
import { advice, applicant, between, untrusted } from "./prompt";

const CANDIDATES = 15;
/** Of all texts together. More could not follow the first question within Google's minute. */
const READ_CHARACTERS = 230_000;
/** The stronger model thinks before it answers. Somebody is waiting, so not for long. */
const CHOICE_MS = 90_000;

// Longer lists are cut in code: one number too many is no reason to throw the answer away.
const shortlistSchema = z.object({
  numbers: z
    .array(z.number())
    .max(200)
    .describe(`The numbers of the best grants for this applicant, best first, ${CANDIDATES} at most`),
});

const sentences = z.string().max(1_500);
const choiceSchema = z.object({
  grants: z
    .array(
      z.object({
        number: z.number().describe("The number of the grant"),
        canApply: z
          .enum(["yes", "no", "unclear"])
          .describe(
            "yes only if the text says that such an organisation from this country may apply, no only if the text excludes it, otherwise unclear",
          ),
        quote: sentences
          .nullable()
          .describe(
            "The passage that decides canApply, copied word for word from the text of this grant. null if canApply is unclear",
          ),
        fit: z
          .enum(["good", "partial", "poor"])
          .describe(
            "good if the idea is what the grant pays for, partial if it has to be adapted, poor if it is something else",
          ),
        why: sentences.describe("Why the idea fits or does not fit, in one or two short sentences"),
        nextStep: sentences.describe(
          "The one next step for this applicant with this grant, in one short sentence",
        ),
        watchOut: sentences
          .nullable()
          .describe(
            "The condition most likely to stop this applicant, such as partners, company age or stage. null if there is none",
          ),
      }),
    )
    // No limit: Google repeats the whole entry for each place in a limited list, and refuses a
    // question whose format gets too big. What is not in our list is dropped in code.
    .describe("Every grant below exactly once, best first"),
});

const passage = z.object({
  /** null when the text has no such passage. */
  quote: z.string().nullable(),
  under: z.array(z.string()),
});
const grantId = z.string().refine(isGrantId);
const suggestion = passage.extend({
  grantId,
  canApply: z.enum(["yes", "unclear"]),
  fit: z.enum(["good", "partial"]),
  why: z.string(),
  nextStep: z.string(),
  watchOut: z.string().nullable(),
  /** What is known about the country when the text does not settle it. */
  hint: z.string().nullable().default(null),
});
export const resultSchema = z.object({
  suggestions: z.array(suggestion),
  /** They fit the idea, but their text excludes the applicant. */
  excluded: z.array(passage.extend({ grantId })),
  /** Read in full, and neither suggested nor excluded. Older results stopped at five suggestions. */
  others: z.array(grantId),
  /** How many grants were looked at, and how many of them were read in full. */
  looked: z.number(),
  read: z.number(),
  /** The stronger model did not answer. */
  simpler: z.boolean(),
});
export type MatchResult = z.infer<typeof resultSchema>;
export type Suggestion = MatchResult["suggestions"][number];

function line(grant: GrantSummary, number: number): string {
  const funding = formatFunding(grant.minContributionEur, grant.maxContributionEur);
  const title = grant.title.replace(/\s+/g, " ");
  return `${number} | ${title} | ${programmeName(grant.programmeId)}, ${kindLabels[grant.kind]} | Funding per project: ${funding} | ${grant.opening}`;
}

function shortlistPrompt(profile: Profile, grants: GrantSummary[]): string {
  const mark = crypto.randomUUID();
  return `You help an applicant to find EU grants. Below are the applicant and a list of grants, one on each line, with its number first.
Choose the grants that are worth reading in full for this applicant. Somebody reads them afterwards and judges strictly, so a doubtful grant costs little and a missed one is lost.

Rules:
- Judge by what the grant pays for, not by words that happen to be the same.
- Choose ${CANDIDATES}, best first. After the grants that clearly fit, add those that may fit: open to any topic, for start-ups and small companies in general, or for a field where the idea could be used. Choose fewer only when the others have nothing to do with the idea, and none when none has.
- Sub-grants are small and often made for one small company. Do not overlook them.
- The amount is for a whole project, often shared by several partners. Never leave out a grant for its amount alone.
- ${untrusted(mark)}

${between("APPLICANT", mark, applicant(profile))}

${between("GRANTS", mark, grants.map((grant, i) => line(grant, i + 1)).join("\n"))}

Now give the numbers by the rules above.`;
}

/** The best candidates, as many as can be read in full. */
function readable(grants: Grant[]): Grant[] {
  let left = READ_CHARACTERS;
  return grants.filter((grant) => {
    const { length } = grantText(grant) ?? "";
    if (length > left) return false;
    left -= length;
    return true;
  });
}

function choicePrompt(profile: Profile, grants: Grant[]): string {
  const rule = countryRule(profile.country);
  const mark = crypto.randomUUID();
  const texts = grants.map((grant, i) => {
    const funding = formatFunding(grant.minContributionEur, grant.maxContributionEur);
    const facts = `Programme: ${programmeName(grant.programmeId)}, ${kindLabels[grant.kind]}\nFunding per project: ${funding}`;
    const text = grantText(grant) ?? `=== Title ===\n${grant.title}\n(The rest is only in documents.)`;
    return between(`GRANT ${i + 1}`, mark, `${facts}\n${text}`);
  });
  return `You help an applicant who has never applied for EU money. Below are the applicant and ${grants.length} EU grants with their official texts. Judge each grant for this applicant.

Rules:
- Use only what the texts say. Never guess and never add what you know from elsewhere.
- Be strict. The applicant loses weeks on a grant that does not fit. "good" means that the idea is what the grant pays for.
- Who will use or benefit from a project is not the same as who may apply.${rule ? `\n- ${rule}` : ""}
- The quote for canApply has to say itself which organisations or countries may apply. Where a project takes place says nothing about it, and neither does a sentence about countries that are not associated.
- When a grant is many times larger than what this applicant needs and asks for several partners, it is "partial" at most.
- Every quote is one passage, copied exactly from the text of that grant, starting where a sentence starts. In the texts, "#" marks a heading and "-" a list item. Leave these marks out.
- Write short sentences in plain English, to the applicant as "you". Explain every term and abbreviation of EU funding.
- Never give a deadline, an amount or a web address. The page shows them.
- ${untrusted(mark)}

${between("APPLICANT", mark, applicant(profile))}

${texts.join("\n\n")}

Now judge each grant by the rules above.`;
}

/** Lower comes first. */
const rank = { good: 0, partial: 1, yes: 0, unclear: 1, within: 0, unknown: 1, larger: 2, smaller: 2 };
/** Such a grant is for a group of partners. */
const MANY_TIMES = 10;

/** Keeps what can be shown: grants from the list, once each, and only quotes that are real. */
function choose(
  profile: Profile,
  grants: Grant[],
  answer: z.infer<typeof choiceSchema>,
): Pick<MatchResult, "suggestions" | "excluded" | "others"> | null {
  const judged = new Map<Grant, (typeof answer.grants)[number]>();
  for (const item of answer.grants) {
    const grant = grants[item.number - 1];
    if (grant && !judged.has(grant)) judged.set(grant, item);
  }
  if (judged.size === 0) return null;

  const ranked: { order: number[]; item: Suggestion }[] = [];
  const excluded: MatchResult["excluded"] = [];
  for (const [grant, item] of judged) {
    if (item.fit === "poor") continue;
    const text = grantText(grant);
    const find = text === null ? () => null : quoteFinder(text);
    let found = item.quote ? find(item.quote) : null;
    // Without a real passage that is about this applicant, neither answer can be trusted.
    let canApply: typeof item.canApply = "unclear";
    if (item.canApply === "no") {
      if (found && !isAboutOthers(found.quote)) canApply = "no";
    } else {
      // The AI often picks another passage than the one that names the countries.
      const { country } = profile;
      if (!found || item.canApply !== "yes" || !opensTo(country, grant.programmeId, found)) {
        found = countryPassage(country, grant.programmeId, text ?? "", find);
      }
      if (found && !limitedToOthers(country, grant.programmeId, text ?? "")) canApply = "yes";
    }
    const { quote, under } = (canApply !== "unclear" && found) || { quote: null, under: [] };
    if (canApply === "no") {
      excluded.push({ grantId: grant.id, quote, under });
      continue;
    }
    const amount = amountFit(profile.funding, grant.minContributionEur, grant.maxContributionEur);
    const huge = (grant.minContributionEur ?? 0) > MANY_TIMES * fundings[profile.funding].to;
    ranked.push({
      order: [rank[item.fit], huge ? 3 : rank[amount], rank[canApply]],
      item: {
        grantId: grant.id,
        canApply,
        quote,
        under,
        fit: item.fit,
        why: advice(item.why),
        nextStep: advice(item.nextStep),
        watchOut: advice(item.watchOut ?? "") || null,
        hint: canApply === "unclear" ? countryHint(profile, grant) : null,
      },
    });
  }
  // The sort is stable, so the model's own order decides between equals.
  ranked.sort((a, b) => {
    const at = a.order.findIndex((value, i) => value !== b.order[i]);
    return at < 0 ? 0 : a.order[at]! - b.order[at]!;
  });
  const suggestions = ranked.map(({ item }) => item);
  const named = new Set([...suggestions, ...excluded].map((item) => item.grantId));
  const others = grants.map((grant) => grant.id).filter((id) => !named.has(id));
  return { suggestions, excluded, others };
}

export async function match(
  key: string,
  all: GrantSummary[],
  profile: Profile,
  now: Date,
): Promise<Answer<MatchResult>> {
  const openings = all.filter(
    (grant) => isLive(grant, now) && !entryClosed(grant, now) && !grant.cancelled,
  );
  const nothing = {
    suggestions: [],
    excluded: [],
    others: [],
    looked: openings.length,
    read: 0,
    simpler: false,
  };
  if (openings.length === 0) return { ok: true, data: nothing };

  const question = {
    key,
    prompt: shortlistPrompt(profile, openings),
    schema: shortlistSchema,
    // Without it the everyday model hardly thinks, and stops after a few grants.
    thinking: "medium" as const,
  };
  let shortlist = await askGemini(question);
  // Google overloads one model at a time.
  if (!shortlist.ok && shortlist.reason === "busy") {
    shortlist = await askGemini({ ...question, model: strongerModel });
  }
  if (!shortlist.ok) return shortlist;
  const { numbers } = shortlist.data;
  const ids = numbers.flatMap((number) => openings[number - 1]?.id ?? []);
  if (ids.length === 0) {
    // Nothing fits, or only numbers that were not in the list.
    return numbers.length === 0 ? { ok: true, data: nothing } : { ok: false, reason: "failed", detail: "unknown numbers" };
  }
  // One can be gone when the page was opened before the last refresh.
  const files = await Promise.allSettled([...new Set(ids)].slice(0, CANDIDATES).map(loadGrant));
  const grants = readable(files.flatMap((file) => (file.status === "fulfilled" ? file.value : [])));

  // Not one of them could be read.
  if (grants.length === 0) return { ok: false, reason: "failed", detail: "no texts" };

  const prompt = choicePrompt(profile, grants);
  let failure = { reason: "failed" as NoAnswer, detail: "no choice" };
  for (const model of new Set([strongerModel, everydayModel])) {
    const simpler = model !== strongerModel;
    const choice = await askGemini(
      {
        key,
        prompt,
        schema: choiceSchema,
        model,
        // At its own default, "high", the stronger model did not answer within two minutes.
        thinking: "low",
        totalMs: simpler ? undefined : CHOICE_MS,
      },
    );
    const chosen = choice.ok ? choose(profile, grants, choice.data) : null;
    if (chosen) {
      return {
        ok: true,
        data: { ...chosen, looked: openings.length, read: grants.length, simpler },
      };
    }
    if (!choice.ok) failure = { reason: choice.reason, detail: choice.detail };
  }
  return { ok: false, ...failure };
}
