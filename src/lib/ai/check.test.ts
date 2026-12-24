import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Grant } from "../grants/types";
import type { Profile } from "../match/profile";
import { baseGrant, google as answerWith, key, stubStorage } from "../testing";
import { checkVersion, runCheck } from "./check";

const horizon = "43108390";
const profile: Profile = {
  organisation: "startup",
  country: "RS",
  sector: "Museums",
  stage: "prototype",
  funding: "500k",
  description: "A tool that finds damage in paintings. We have no partners in Spain yet.",
};
const item = {
  kind: "other",
  condition: "You need partners.",
  quote: "You need three partners",
  answer: "met",
  applicantSays: "partners in Spain",
  note: null as string | null,
};

beforeEach(() => {
  stubStorage();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function save(changes: Partial<Grant> = {}): Grant {
  const conditionsHtml = "<p>You need three partners. The product must be tested.</p>";
  return { ...baseGrant, conditionsHtml, ...changes };
}
const google = (...conditions: Partial<typeof item>[]) =>
  answerWith([{ conditions: conditions.map((one) => ({ ...item, ...one })) }]);
async function check(grant: Grant, ...conditions: Partial<typeof item>[]) {
  google(...conditions);
  const answer = await runCheck(key, profile, grant);
  if (!answer.ok) throw new Error(answer.detail);
  return answer.data.conditions;
}
/** The line on the country, which code adds. */
const isOurs = ({ condition }: { condition: string }) => condition.startsWith("Organisations from");
const first = async (grant: Grant, condition: Partial<typeof item>) =>
  (await check(grant, condition)).find((one) => !isOurs(one))!;

test("an answer is shown with everything the applicant wrote about the idea", async () => {
  expect(await first(save(), {})).toMatchObject({
    answer: "met",
    quote: "You need three partners.".slice(0, -1),
    // Not only the words that sound like the opposite.
    applicantSays: profile.description,
  });
});

test.each([
  ["a passage that the text does not have", { quote: "You need ten partners" }],
  ["words that the applicant did not write", { applicantSays: "We have ten partners" }],
  ["only a part of a word", { applicantSays: "art" }],
  ["no words of the applicant", { applicantSays: null as unknown as string }],
])("with %s the answer is not clear", async (_, change) => {
  for (const answer of ["met", "not met"]) {
    const shown = await first(save({ title: `Grant ${answer}` }), {
      ...change,
      answer,
      note: "Because.",
    });
    expect(shown).toMatchObject({ answer: "unclear", applicantSays: null, note: null });
  }
});

test("what is not met comes first, and addresses in the AI's words are removed", async () => {
  const conditions = await check(
    save(),
    {},
    {
      answer: "unclear",
      applicantSays: null as unknown as string,
      note: "Ask www.evil.example or evil-grants.tech now",
    },
    {
      quote: "The product must be tested",
      answer: "not met",
      applicantSays: "Stage: Prototype",
      note: "It is a prototype.",
    },
  );
  expect(conditions.map(({ answer }) => answer)).toEqual(["not met", "unclear", "unclear", "met"]);
  expect(conditions[0]!.note).toBe("It is a prototype.");
  expect(JSON.stringify(conditions)).not.toMatch(/evil/);
});

test.each([
  ["We still need:\n- partners in Spain", "We still need: - partners in Spain"],
  ["We do not yet have\npartners in Spain.", "We do not yet have partners in Spain."],
  ["We have none (e.g. partners in Spain).", "We have none (e.g. partners in Spain)."],
  [
    "None yet, e.g. Universities or partners in Spain.",
    "None yet, e.g. Universities or partners in Spain.",
  ],
  [
    "We still need:\n1. Partners in Spain\n2. A lab",
    "We still need: 1. Partners in Spain 2. A lab",
  ],
  ["We lack the following. Partners in Spain.", "We lack the following. Partners in Spain."],
  ["Do we have partners in Spain? No.", "Do we have partners in Spain? No."],
  ["Copartners in Spain and partners in Spain.", "Copartners in Spain and partners in Spain."],
])("words come with what turns them around: %j", async (description, whole) => {
  google({});
  const answer = await runCheck(key, { ...profile, description }, save());
  const { conditions } = answer.ok ? answer.data : { conditions: [] };
  expect(conditions.find(({ answer }) => answer === "met")!.applicantSays).toBe(whole);
});

test("a long list keeps what is not met, and the country", async () => {
  const many = Array.from({ length: 25 }, () => ({}));
  const conditions = await check(save(), ...many, { answer: "not met", note: "Because." });
  expect(conditions).toHaveLength(21);
  expect(conditions[0]!.answer).toBe("not met");
  expect(conditions.some(isOurs)).toBe(true);
});

test("an answer without conditions is no result", async () => {
  const grant = save();
  for (const none of [[], [{ condition: " " }]]) {
    google(...none);
    expect(await runCheck(key, profile, grant)).toMatchObject({ ok: false, reason: "failed" });
  }
});

const place = { condition: "The place.", applicantSays: "Country: Serbia" };
const open = "Legal entities established in a Member State or associated country are eligible.";
const members = "Only applicants established in a Member State may apply.";
const region = "Your company must be based in the Danube region.";
const standard =
  "A number of non-EU countries that are not automatically eligible for funding have made specific provisions for making funding available.";
// The programme, the text, what the AI quotes and answers, then the AI's line and ours.
test.each([
  ["includes Serbia", horizon, [open], open, "met", "met", "met"],
  ["includes Serbia, and the AI says no", horizon, [open], open, "not met", "unclear", "met"],
  ["includes Serbia elsewhere", horizon, [open, region], region, "not met", "unclear", "met"],
  ["has a narrower rule", horizon, [open, region], region, "met", "unclear", "met"],
  ["is of another programme", "1", [open], open, "met", "unclear", "unclear"],
  ["is for members only", horizon, [members], members, "met", "unclear", "unclear"],
  ["excludes Serbia", horizon, [members], members, "not met", "not met", undefined],
  ["limits elsewhere what it opens", horizon, [open, members], open, "met", "unclear", "unclear"],
  ["has the standard sentence", horizon, [standard], standard, "not met", "unclear", "unclear"],
])("a grant that %s", async (_, programmeId, texts, quote, answer, theirs, ours) => {
  const conditionsHtml = texts.map((text) => `<p>${text}</p>`).join("");
  // Whatever the AI calls it.
  for (const kind of ["country", "other"]) {
    const grant = save({ programmeId, conditionsHtml, title: `Grant ${kind}` });
    const conditions = await check(grant, { ...place, kind, quote, answer });
    const answers = [conditions.find((one) => !isOurs(one)), conditions.find(isOurs)];
    expect(
      answers.map((one) => one?.answer),
      kind,
    ).toEqual([theirs, ours]);
  }
});

test("only the applicant's country decides a condition about a place", async () => {
  const grant = save({ programmeId: horizon, conditionsHtml: `<p>${open}</p>` });
  const partners = { kind: "country", condition: "You need three countries.", quote: open };
  const none = null as unknown as string;
  const conditions = await check(
    grant,
    { ...partners, applicantSays: none },
    { ...partners, applicantSays: "partners in Spain" },
    { ...partners, applicantSays: "Country: Serbia", answer: "not met", note: "Because." },
  );
  expect(conditions.map(({ answer }) => answer)).toEqual(["unclear", "unclear", "unclear", "met"]);
  const settled = "The app could not confirm this. Check it on the official page.";
  expect(conditions.map(({ note }) => note)).toEqual([null, settled, settled, null]);
  expect(isOurs(conditions[3]!)).toBe(true);
});

test("the country is answered even when the AI does not name it", async () => {
  const ours = async (conditionsHtml: string) => {
    const text = `<p>You need three partners.</p><p>${conditionsHtml}</p>`;
    return (await check(save({ programmeId: horizon, conditionsHtml: text }), {})).find(
      isOurs,
    )!;
  };
  const missing = await ours("");
  expect(missing).toMatchObject({ answer: "unclear", quote: null });
  expect(missing.note).toContain("Serbia takes part in Horizon Europe");
  expect(await ours(open)).toMatchObject({ answer: "met", applicantSays: "Country: Serbia" });
  expect((await ours(members)).note).toContain("limits which countries");
});

test("a changed text, idea or amount makes a check outdated", () => {
  const grant = save();
  const versions = [
    checkVersion(profile, grant),
    checkVersion(profile, save({ descriptionHtml: "<p>New.</p>" })),
    checkVersion(profile, save({ maxContributionEur: 5 })),
    checkVersion({ ...profile, country: "ME" }, grant),
  ];
  expect(new Set(versions).size).toBe(4);
  expect(checkVersion({ ...profile }, save())).toBe(versions[0]);
});

test("without a text nothing is asked", async () => {
  const sent = google({});
  const empty = save({ descriptionHtml: "", conditionsHtml: "" });
  expect(await runCheck(key, profile, empty)).toMatchObject({ ok: false });
  expect(sent).toEqual([]);
});

test("the question holds both texts between marks, and thinks a little", async () => {
  const sent = google({});
  await runCheck(key, profile, save());
  const { prompt, model, thinking } = sent[0]!;
  const [, mark] = /START OF APPLICANT (\S{36})\n/.exec(prompt)!;
  expect(prompt).toContain(`END OF GRANT ${mark}`);
  expect(prompt).toContain("Organisation: Startup");
  expect(prompt).toContain("You need three partners.");
  expect([model, thinking]).toEqual(["gemini-3.5-flash-lite", "medium"]);
});
