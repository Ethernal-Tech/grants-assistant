import { expect, test } from "vitest";
import { sampleGrants } from "../grants/samples";
import { quoteFinder } from "../grants/quote";
import {
  countryHint,
  countryPassage,
  countryRule,
  isAboutOthers,
  limitedToOthers,
  opensTo,
} from "./country";
import type { Profile } from "./profile";

const horizon = "43108390";
const digital = "43152860";
const boilerplate =
  "A number of non-EU/non-Associated Countries that are not automatically eligible for funding have made specific provisions for making funding available for their participants in Horizon Europe projects.";

test.each([
  "Applicants from Serbia are no longer eligible.",
  "No legal entity established in Serbia may apply.",
  "Participation is closed to legal entities established in associated countries.",
  "Applicants should note that Serbia is currently suspended from funding.",
  "Applicants must be established in a Member State; participants from associated countries may join only as associated partners.",
  "Legal entities established in Member States and associated countries participating in the EuroHPC Joint Undertaking are eligible.",
  "Legal entities established in Associated Countries members of the European Economic Area are eligible.",
  "Legal entities established in the EEA associated countries are eligible.",
  "Any legal entity established within the EU may apply.",
  "Any legal entity in the European Union may apply.",
  "Any legal entity having its seat in Norway or Iceland may apply.",
  "Applicants must demonstrate cooperation with stakeholders in associated countries.",
  "The participation of end users from Serbia is encouraged.",
  "Each consortium is required to include legal entities from associated countries.",
])("no proof for Serbia: %s", (quote) => {
  expect(opensTo("RS", horizon, { quote, under: [] })).toBe(false);
  expect(opensTo("RS", horizon, { quote, under: ["Eligibility conditions"] })).toBe(false);
});

// Mostly sentences from real grants.
test.each([
  [
    "RS",
    horizon,
    "participation in this topic is limited to legal entities established in Member States and Associated Countries.",
    true,
  ],
  [
    "RS",
    digital,
    "participation in this topic is limited to legal entities established in Member States and Associated Countries.",
    false,
  ],
  [
    "RS",
    digital,
    "To be eligible, applicants shall be based in the Enlargement Countries, which are Albania, Montenegro, North Macedonia, Serbia, and Ukraine.",
    true,
  ],
  [
    "RS",
    horizon,
    "participation is limited to legal entities established in Member States, Iceland and Norway and the following additional associated countries: Canada, Israel and Japan.",
    false,
  ],
  [
    "RS",
    horizon,
    "The living labs should be located in at least three different Member States and/or Associated Countries.",
    false,
  ],
  ["RS", horizon, boilerplate, false],
  [
    "RS",
    horizon,
    "legal entities established in non-associated third countries may exceptionally participate",
    false,
  ],
  [
    "RS",
    horizon,
    "Applications may only be submitted by one legal entity (mono-beneficiary).",
    false,
  ],
  ["RS", null, "any legal entity may apply", true],
  ["ME", horizon, "legal entities established in Member States and Associated Countries", true],
  ["GB", horizon, "legal entities established in Member States and Associated Countries", true],
  // Associated only to a part, or not at all.
  ["CA", horizon, "legal entities established in Member States and Associated Countries", false],
  ["US", horizon, "legal entities established in Member States and Associated Countries", false],
  ["TR", digital, "Applicants from Turkey and Serbia can apply.", true],
  ["BA", digital, "To be eligible, applicants shall be based in Bosnia and Herzegovina.", true],
  ["GB", digital, "Applicants from Ukraine can apply.", false],
  ["HR", digital, "legal entities established in a Member State", true],
  ["other", digital, "SMEs from Another country may apply", false],
  ["RS", digital, "Any legal entity established in a Member State may apply.", false],
  ["RS", digital, "Europe must stay competitive in AI applications worldwide.", false],
  ["RS", horizon, "Proposals should establish links between research communities in Member States and Associated Countries.", false],
  ["RS", horizon, "Legal entities established in Serbia are not eligible.", false],
  ["RS", horizon, "legal entities established in Member States and associated countries that are members of the European Economic Area.", false],
  ["RS", horizon, "Any legal entity, regardless of its place of establishment, including legal entities from non-associated third countries, is eligible to participate.", true],
  ["RS", horizon, "European: established in an EU Member State or Horizon Europe Associated Country eligible for this call.", true],
  ["RS", horizon, "In WIDERA calls, the countries eligible for hosting coordinators of widening actions are Bulgaria and all Associated Countries with equivalent characteristics (Albania, Serbia, Tunisia)", true],
])("%s in %s: %s", (country, programme, quote, open) => {
  expect(opensTo(country, programme, { quote, under: [] })).toBe(open);
});

test("the lines above a quote count too", () => {
  const list = "Serbia and Türkiye";
  expect(opensTo("RS", digital, { quote: list, under: ["Who can apply?"] })).toBe(true);
  expect(opensTo("RS", digital, { quote: list, under: ["Who cannot apply?"] })).toBe(false);
  const under = ["2. Eligible Countries"];
  expect(opensTo("RS", digital, { quote: list, under: ["The following are non-eligible countries:"] })).toBe(false);
  // Where the work takes place is not who may apply, whatever stands above it.
  const labs = "The living labs should be located in at least three different Associated Countries.";
  expect(opensTo("RS", horizon, { quote: labs, under })).toBe(false);
});

test("the passage that names the country is found in the text", () => {
  const named = "To be eligible, applicants shall be based in Albania, Serbia, and Ukraine.";
  const text = `=== Conditions ===\n# Countries\n- ${named}\nMore.`;
  const passage = countryPassage("RS", digital, text, quoteFinder(text));
  expect(passage?.quote).toContain("Serbia");
  expect(passage?.under).toEqual(["Countries"]);
  expect(countryPassage("ME", digital, text, quoteFinder(text))).toBeNull();
  const not = "# Not eligible\nLegal entities established in Serbia.";
  expect(countryPassage("RS", digital, not, quoteFinder(not))).toBeNull();
});

test("a limit elsewhere in the text outweighs a general sentence", () => {
  // From EIC STEP Scale Up.
  const step =
    "Any legal entity, regardless of its place of establishment, is eligible to participate.\nparticipation is limited to SMEs established in the Union, in Ukraine, or in an EEA member associated to Horizon Europe.";
  expect(limitedToOthers("RS", horizon, step)).toBe(true);
  const both = "Legal entities established in Member States and Associated Countries are eligible.";
  expect(limitedToOthers("RS", horizon, `${both} However, for this topic associated countries are excluded.`)).toBe(true);
  expect(limitedToOthers("RS", horizon, both)).toBe(false);
  // It limits how many, not from where.
  const one = "Applications may only be submitted by one legal entity (mono-beneficiary).";
  expect(limitedToOthers("RS", horizon, one)).toBe(false);
  expect(limitedToOthers("RS", horizon, "participation is limited to legal entities established in Member States and Associated Countries.")).toBe(false);
});

test("a passage about placements or sub-grants is no proof", () => {
  const text = "Eligible third parties are companies established in a Member State or an Associated Country.";
  expect(countryPassage("RS", horizon, text, quoteFinder(text))).toBeNull();
});

test("an endless line does not slow the search down", () => {
  const text = "legal entities established in Serbia ".repeat(6_000);
  const started = performance.now();
  expect(countryPassage("RS", horizon, text, () => null)).toBeNull();
  expect(performance.now() - started).toBeLessThan(200);
});

test("the standard sentence about other countries is recognised", () => {
  expect(isAboutOthers(boilerplate)).toBe(true);
  expect(isAboutOthers("Companies from Serbia are not eligible.")).toBe(false);
  // A "no" for an applicant from such a country.
  const no = "Legal entities established in non-associated countries are not eligible to participate.";
  expect(isAboutOthers(no)).toBe(false);
});

test("the hint is only for countries in Horizon Europe, and for grants without limits", () => {
  const grant = sampleGrants(new Date()).find(({ programmeId }) => programmeId === horizon)!;
  const profile = { country: "RS" } as Profile;
  expect(countryHint(profile, grant)).toContain("can usually apply");
  expect(countryHint({ country: "ME" } as Profile, grant)).toContain("Montenegro takes part");
  expect(countryHint({ country: "DE" } as Profile, grant)).toContain("Germany is in the EU");
  for (const country of ["CA", "US", "LI", "other"]) {
    expect(countryHint({ country } as Profile, grant), country).toBeNull();
  }
  expect(countryHint(profile, { ...grant, programmeId: digital })).toBeNull();
  expect(countryHint(profile, { ...grant, kind: "cascade" })).toBeNull();
  expect(countryHint(profile, { ...grant, kind: "eit" })).toBeNull();
  for (const rule of [
    "For this reason, participation <b>is limited</b> to legal entities established in Member States.",
    "Only legal entities established in EU Member States are eligible.",
    "Legal entities from Serbia are not eligible.",
    "Applicants must be established in an EU Member State.",
    "Eligible applicants: legal entities established in EU Member States.",
    "Only legal entities from EU Member States are eligible.",
    "Participation is limited, e.g. for security reasons, to legal entities established in Member States.",
    "Proposals must be submitted by legal entities established in the EU.",
    "Applicants must be established in an EU country.",
    "Eligible applicants are SMEs established in the European Union.",
    "Legal entities established in EU-27 Member States are eligible to apply.",
    "Applicants must be located in one of the EU Member States.",
    "Eligible countries: EU Member States and EEA countries.",
    "Entities established in countries other than Member States are not eligible.",
    "Eligibility is restricted to entities established in Member States, Iceland and Norway.",
  ]) {
    expect(countryHint(profile, { ...grant, conditionsHtml: `<p>${rule}</p>` })).toBeNull();
  }
});

test("the AI is told what is known about the country, and nothing else", () => {
  expect(countryRule("DE")).toBe("Germany is a Member State of the EU.");
  expect(countryRule("RS")).toContain('"associated countries" includes Serbia');
  expect(countryRule("KR")).toContain("only to a part of Horizon Europe");
  for (const country of ["US", "LI", "MA", "other"]) expect(countryRule(country)).toBeNull();
});
