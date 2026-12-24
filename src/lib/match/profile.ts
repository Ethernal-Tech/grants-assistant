// What somebody tells about an idea and who would apply with it.
import { z } from "zod";

export const organisations = {
  startup: "Startup",
  sme: "Small or medium company (SME)",
  research: "Research organisation or university",
  ngo: "Non-profit organisation (NGO)",
  public: "Public body",
  individual: "Individual",
} as const;

/** What the form offers. Any other text can be written instead. */
export const sectors = [
  "Agriculture and food",
  "Artificial intelligence",
  "Biotechnology",
  "Blockchain and Web3",
  "Climate and environment",
  "Construction and housing",
  "Culture, media and games",
  "Cybersecurity",
  "Defence and security",
  "Education and skills",
  "Energy",
  "Finance (FinTech)",
  "Health and medical technology",
  "Legal and public services",
  "Manufacturing and robotics",
  "Retail and e-commerce",
  "Software and data",
  "Space",
  "Tourism",
  "Transport and logistics",
  "Water and oceans",
];
/** Chosen in the list when the field is written in `customSector`. */
export const otherSector = "other";

export const stages = {
  idea: "Idea",
  prototype: "Prototype",
  pilot: "Pilot",
  market: "Market-ready",
  scaling: "Scaling",
} as const;

export const fundings = {
  "50k": { label: "Under €50,000", from: 0, to: 50_000 },
  "500k": { label: "€50,000 to €500,000", from: 50_000, to: 500_000 },
  "2500k": { label: "€500,000 to €2.5 million", from: 500_000, to: 2_500_000 },
  more: { label: "Over €2.5 million", from: 2_500_000, to: Infinity },
} as const;

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const countryCodes =
  "AL AD AM AT AZ BE BA BG CA HR CY CZ DK EG EE FO FI FR GE DE GR HU IS IE IL IT JP XK LV LI LT LU MT MD MC ME MA NL NZ MK NO PL PT RO SM RS SK SI KR ES SE CH TN TR UA GB US".split(
    " ",
  );
/** Those that EU programmes most often work with, by name. */
export const countries: [code: string, name: string][] = [
  ...countryCodes
    .map((code): [string, string] => [code, countryNames.of(code)!])
    .sort(([, a], [, b]) => a.localeCompare(b, "en")),
  ["other", "Another country"],
];

export const maxSector = 100;
export const maxDescription = 1_000;

const keys = <T extends object>(options: T) =>
  z.enum(Object.keys(options) as [keyof T & string, ...(keyof T & string)[]]);
/** Browsers send a line break as two characters, but count it as one. */
const words = (max: number) =>
  z
    .string()
    .transform((text) => text.replace(/\r\n?/g, "\n").trim())
    .pipe(z.string().min(1).max(max));

export const profileSchema = z.object({
  organisation: keys(organisations),
  country: z.enum(countries.map(([code]) => code)),
  sector: words(maxSector),
  stage: keys(stages),
  funding: keys(fundings),
  description: words(maxDescription),
});
/**
 * The form as it was sent, with the sector that was chosen or written. Without scripts nothing asks
 * for the written one, and refusing the form would lose the whole idea.
 */
export function readProfile(form: FormData) {
  const fields = Object.fromEntries(form);
  if (fields.sector === otherSector) {
    const custom = fields.customSector;
    fields.sector = (typeof custom === "string" && custom.trim()) || "Other";
  }
  return profileSchema.safeParse(fields);
}
export type Profile = z.infer<typeof profileSchema>;

export const countryName = (code: string) =>
  countries.find(([known]) => known === code)?.[1] ?? code;

/** The profile in words, for the page, the AI and the saved file. */
export function profileFacts(profile: Profile): [label: string, value: string][] {
  return [
    ["Organisation", organisations[profile.organisation]],
    ["Country", countryName(profile.country)],
    ["Field or sector", profile.sector],
    ["Stage", stages[profile.stage]],
    ["Funding needed", fundings[profile.funding].label],
  ];
}

/** How what a grant publishes for one project compares with what is needed. */
export function amountFit(
  funding: Profile["funding"],
  min: number | null,
  max: number | null,
): "within" | "larger" | "smaller" | "unknown" {
  if (min === null && max === null) return "unknown";
  const { from, to } = fundings[funding];
  if ((min ?? 0) > to) return "larger";
  if ((max ?? Infinity) < from) return "smaller";
  return "within";
}
