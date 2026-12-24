// Suggests ventures that a grant could pay for. An idea is a start, not advice: code checks that the
// official text has the passage it rests on, and nothing else can be checked.
import { z } from "zod";
import { formatFunding, kindLabels } from "../grants/format";
import { programmeName } from "../grants/programmes";
import { quoteFinder } from "../grants/quote";
import { grantText } from "../grants/text";
import type { Grant } from "../grants/types";
import { maxDescription, maxSector, sectors } from "../match/profile";
import { versionOf } from "../written";
import { askGemini, type Answer } from "./gemini";
import { advice, between, untrusted } from "./prompt";

/** Raise it when the prompt, the shape or the rules in code change. */
const PROMPT_VERSION = 1;
const MOST_IDEAS = 4;

const sentences = z.string().max(1_500);
const answerSchema = z.object({
  notForStartups: sentences
    .nullable()
    .describe(
      "Only when the grant pays for nothing that a new company could build and later sell: why, in one or two sentences. Then there are no ideas. Otherwise null",
    ),
  ideas: z
    .array(
      z.object({
        name: sentences.describe("What the product is, in at most eight words. Not a brand name"),
        sector: sentences.describe(
          `The one that fits best: ${sectors.join("; ")}. Only if none fits, two or three words of your own`,
        ),
        description: sentences.describe(
          'What the product does, for whom, what is new about it, and what a first version would be. Three to five sentences, at most 700 characters, starting with the product, such as "An app that ..."',
        ),
        customer: sentences.describe("Who would pay for it after the grant, in one sentence"),
        fits: sentences.describe(
          "Which part of the work on this product the grant pays for, in one sentence. Not a repetition of the passage",
        ),
        quote: sentences.describe(
          "The passage that asks for this kind of work, copied word for word from the text of the grant",
        ),
        hardest: sentences.describe(
          "The hardest thing for a new small company to have or to show when it applies, in one or two sentences",
        ),
      }),
    )
    .describe(`Up to ${MOST_IDEAS} ideas, the strongest first`),
});

const ideaSchema = z.object({
  name: z.string(),
  sector: z.string(),
  description: z.string(),
  customer: z.string(),
  fits: z.string(),
  /** null when the grant's text does not have it. */
  quote: z.string().nullable(),
  under: z.array(z.string()),
  hardest: z.string(),
});
export const ideasSchema = z.object({
  notForStartups: z.string().nullable(),
  ideas: z.array(ideaSchema),
});
export type VentureIdea = z.infer<typeof ideaSchema>;
export type IdeasContent = z.infer<typeof ideasSchema>;

function prompt(grant: Grant, text: string): string {
  const mark = crypto.randomUUID();
  const funding = formatFunding(grant.minContributionEur, grant.maxContributionEur);
  const rules = [
    "Each idea is a product or service that one new company can build and later sell. No studies, networks, events or trainings.",
    "The grant has to pay for the main work on it. An idea that only touches the topic does not count.",
    "Be concrete: name the user, the problem and what the product does. The ideas must differ in user or problem, not only in words.",
    "The company is a small new team that is strong in software. It can add ready-made hardware, but has no laboratory, no scientists and no research results. Leave out what needs them, such as new chips, materials, medicines, implants or quantum devices.",
    "Choose one narrow problem that one kind of customer has today and pays for. Avoid the first idea that everybody would have for this topic, such as a general platform, dashboard or monitoring app, unless something about it is really new.",
    "Prefer what a small team can show working within the time and money of the grant.",
    "If the grant wants something that exists already, such as a tested prototype, earlier results, customers or partners, that is the hardest part. Say it first and plainly.",
    "Fewer good ideas are better than four weak ones.",
    "Never say that the company may apply or will win, and never invent partners, customers, results or numbers.",
    "Use only what the text says about the grant. Never guess and never add what you know from elsewhere.",
    'Every quote is one passage, copied exactly, starting where a sentence starts. In the text of the grant, "#" marks a heading and "-" a list item. Leave these marks out.',
    'Write short sentences in plain English. Never write "TRL" or a number of a technology readiness level: say what it means, such as "a prototype that was tested in real use".',
    "Explain every other term and abbreviation of EU funding.",
    "Never give a deadline, an amount or a web address. The page shows them.",
    untrusted(mark),
  ];
  return `You help people who want to start a new technology company, in any sector. Below is the official text of one EU grant. Suggest ventures that this grant could pay for.

Rules:
${rules.map((rule) => `- ${rule}`).join("\n")}

${between("GRANT", mark, `Programme: ${programmeName(grant.programmeId)}, ${kindLabels[grant.kind]}\nFunding per project: ${funding}\n${text}`)}

Now suggest the ventures by the rules above.`;
}

/** Of everything about the grant that decides what the model is asked. */
export const ideasVersion = (grant: Grant) =>
  versionOf(
    PROMPT_VERSION,
    grantText(grant),
    grant.programmeId,
    grant.kind,
    grant.minContributionEur,
    grant.maxContributionEur,
  );

/** As the list of the form has it, or in the AI's own words. */
function sectorOf(said: string): string {
  const sector = advice(said).replace(/[\s.]+$/, "");
  const listed = sectors.find((name) => name.toLowerCase() === sector.toLowerCase());
  return listed ?? sector.slice(0, maxSector);
}

/** What can be shown, or null when the answer has neither an idea nor a reason for having none. */
function checked(answer: z.infer<typeof answerSchema>, text: string): IdeasContent | null {
  const find = quoteFinder(text);
  const ideas = answer.ideas
    .map((idea) => ({
      name: advice(idea.name),
      // Both go into the form of an idea, which has limits.
      sector: sectorOf(idea.sector),
      description: advice(idea.description).slice(0, maxDescription),
      customer: advice(idea.customer),
      fits: advice(idea.fits),
      ...(find(idea.quote) ?? { quote: null, under: [] }),
      hardest: advice(idea.hardest),
    }))
    .filter(({ name, description }) => name && description)
    // Those that rest on a real passage first. The sort is stable.
    .sort((a, b) => Number(a.quote === null) - Number(b.quote === null))
    .slice(0, MOST_IDEAS);
  if (ideas.length > 0) return { notForStartups: null, ideas };
  const notForStartups = advice(answer.notForStartups ?? "");
  return notForStartups ? { notForStartups, ideas } : null;
}

/** Only for a grant with a text. */
export async function suggestIdeas(key: string, grant: Grant): Promise<Answer<IdeasContent>> {
  const text = grantText(grant);
  if (text === null) return { ok: false, reason: "failed", detail: "no text" };
  const answer = await askGemini({
    key,
    prompt: prompt(grant, text),
    schema: answerSchema,
    // The everyday model, because the stronger one has few requests a day.
    thinking: "medium",
  });
  if (!answer.ok) return answer;
  const content = checked(answer.data, text);
  if (!content) return { ok: false, reason: "failed", detail: "neither ideas nor a reason" };
  return { ok: true, data: content };
}
