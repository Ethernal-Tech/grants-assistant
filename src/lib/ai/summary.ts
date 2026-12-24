// Explains one grant in plain language. Code checks that the official text has every quote.
import { z } from "zod";
import { quoteFinder } from "../grants/quote";
import { grantText } from "../grants/text";
import type { Grant } from "../grants/types";
import { versionOf } from "../written";
import { askGemini, type Answer } from "./gemini";
import { advice, between, untrusted } from "./prompt";

/** Raise it when the prompt or the shape changes: summaries made before are then outdated. */
const PROMPT_VERSION = 2;

const sentences = z.string().max(1_000);
const quoted = z.object({
  text: sentences.describe("One or two short sentences in plain English"),
  quote: sentences.describe(
    "The passage that says so, copied word for word from the text, without leaving anything out",
  ),
});

const answerSchema = z.object({
  funds: sentences.min(1).describe("What this grant pays for, in two or three sentences"),
  whoCanApply: quoted
    .nullable()
    .describe(
      "Who can apply for this money and receive it. Not who will use or benefit from what the project makes. null if the text does not say, or only points to another document",
    ),
  outsideEu: quoted
    .nullable()
    .describe(
      "What the text says about applicants from outside the EU or from associated countries. If the text names countries, name them. null if the text does not say",
    ),
  amount: sentences.nullable().describe("How much one project can get. null if the text does not say"),
  costs: sentences
    .nullable()
    .describe("Which share of the costs is paid, and for what. null if the text does not say"),
  duration: sentences.nullable().describe("How long the support for one applicant or one project lasts. Not how long the programme or the call runs. null if the text does not say"),
  conditions: z
    .array(quoted)
    .max(12)
    .describe("The conditions that decide whether somebody can apply, most important first"),
  unclear: z
    .array(sentences)
    .max(8)
    .describe(
      "What an applicant needs to know and the text leaves unclear or only points to another document for. Not what is already null above. Empty if there is nothing",
    ),
});

const checkedQuote = quoted.extend({
  /** null when the grant's text does not have it. */
  quote: z.string().nullable(),
  /** What the quote stands under, such as "Who cannot apply?", from the outside in. */
  under: z.array(z.string()),
});
export const summarySchema = answerSchema.extend({
  whoCanApply: checkedQuote.nullable(),
  outsideEu: checkedQuote.nullable(),
  conditions: z.array(checkedQuote),
});
export type SummaryContent = z.infer<typeof summarySchema>;
export type Quoted = SummaryContent["conditions"][number];

/** Then the page shows the portal's amounts, and the model is not asked for them. */
const hasAmounts = (grant: Grant) =>
  grant.minContributionEur !== null || grant.maxContributionEur !== null;

function prompt(grant: Grant, text: string): string {
  // Unknown to whoever wrote the text, so the text cannot pretend to end.
  const mark = crypto.randomUUID();
  const rules = [
    "Use only what the text says. Never guess and never add what you know from elsewhere.",
    "Write short sentences in plain English. Explain every term and abbreviation of EU funding.",
    "Where the text does not say something, answer null, or name it under what is unclear.",
    "Every quote is one passage, copied exactly from the text. Never join two passages. Start it where a sentence starts.",
    'In the text, "#" marks a heading and "-" a list item. Leave these marks out of quotes.',
    'In the text, "^" stands before a footnote number or an exponent. Leave footnote numbers out.',
    "Never give a deadline or closing date, in no answer. You may say that the text names one.",
    "Never give a web address. The page shows the official one.",
    "The reader already sees the deadlines and the budget of the whole call: never call them missing or unclear.",
    hasAmounts(grant) &&
      'The reader already sees how much a project can get, so "amount" must be null, and no other answer may mention that amount or call it missing.',
  ].filter(Boolean);
  return `You explain EU grants to people at a small company who have never applied for EU money.
Below is the official text of one grant. Summarise it for them.

Rules:
${rules.map((rule) => `- ${rule}`).join("\n")}
- ${untrusted(mark)}

${between("TEXT", mark, text)}

Now write the summary by the rules above.`;
}

/** Of everything about the grant that decides what the model is asked. */
export const summaryVersion = (grant: Grant) =>
  versionOf(PROMPT_VERSION, grantText(grant), hasAmounts(grant));

/** What the model wrote, without empty answers, addresses and quotes that the text does not have. */
function checked(answer: z.infer<typeof answerSchema>, text: string): SummaryContent {
  const said = (value: string | null) => advice(value ?? "") || null;
  const find = quoteFinder(text);
  const check = (item: z.infer<typeof quoted>): Quoted => ({
    text: advice(item.text),
    ...(find(item.quote) ?? { quote: null, under: [] }),
  });
  const checkIfSaid = (item: z.infer<typeof quoted> | null) =>
    item && said(item.text) ? check(item) : null;
  return {
    funds: advice(answer.funds),
    whoCanApply: checkIfSaid(answer.whoCanApply),
    outsideEu: checkIfSaid(answer.outsideEu),
    amount: said(answer.amount),
    costs: said(answer.costs),
    duration: said(answer.duration),
    conditions: answer.conditions.filter((item) => said(item.text)).map(check),
    unclear: answer.unclear.flatMap((item) => said(item) ?? []),
  };
}

/** Only for a grant with a text. */
export async function summarise(key: string, grant: Grant): Promise<Answer<SummaryContent>> {
  const text = grantText(grant);
  if (text === null) return { ok: false, reason: "failed", detail: "no text" };
  const answer = await askGemini({ key, prompt: prompt(grant, text), schema: answerSchema });
  return answer.ok ? { ok: true, data: checked(answer.data, text) } : answer;
}
