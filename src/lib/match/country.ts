// Whether a passage says that an organisation from the applicant's country may apply. The AI often
// picks one that only sounds like it.
import type { Passage } from "../grants/quote";
import type { Grant } from "../grants/types";
import { countryName, type Profile } from "./profile";

export const horizonEurope = "43108390";
const members = new Set(
  "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "),
);
/**
 * Associated to all of Horizon Europe, from "List of Participating Countries in Horizon Europe" of
 * the European Commission, version 4.2 of 7 October 2026. The United Kingdom is so except for the
 * EIC Fund.
 */
const associates = new Set("AL AM BA CH EG FO GB GE IL IS MD ME MK NO RS TN TR UA XK".split(" "));
/** From the same list: only to its Pillar II, so a general sentence proves nothing for them. */
const partly = new Set("CA JP KR NZ".split(" "));

/** Horizon Europe is the only programme of which the app knows this. */
const associated = (country: string, programmeId: string | null) =>
  associates.has(country) && programmeId === horizonEurope;

/** Other names in use for the same country, beside the one in the form. */
const alsoCalled: Record<string, string[]> = {
  BA: ["Bosnia and Herzegovina"],
  CZ: ["Czech Republic"],
  GB: ["UK"],
  KR: ["Republic of Korea"],
  TR: ["Turkey"],
  US: ["USA"],
};
/** As words of their own, or "UK" would also be found in the middle of others. */
const isNamed = (country: string, text: string) =>
  country !== "other" &&
  [countryName(country), ...(alsoCalled[country] ?? [])].some((name) =>
    new RegExp(`(?<![\\p{L}\\p{N}])${name}(?!\\p{L})`, "iu").test(text),
  );

/** What the AI is told about the country of the applicant. Null when nothing is known. */
export function countryRule(country: string): string | null {
  const name = countryName(country);
  if (members.has(country)) return `${name} is a Member State of the EU.`;
  if (associates.has(country)) {
    return `${name} is associated to Horizon Europe. In grants of Horizon Europe, "associated countries" includes ${name}, unless the text of the grant names its own list of countries without ${name}. For every other programme you do not know it.`;
  }
  if (partly.has(country)) {
    return `${name} is associated only to a part of Horizon Europe (Pillar II). Unless the text of a grant names ${name}, you do not know whether "associated countries" includes it.`;
  }
  return null;
}

/** A standard sentence in half of all grants. It is about the countries that are not associated. */
const standardSentence =
  /[^.]*\bnot automatically eligible for funding have made specific provisions\b[^.]*\.?/gi;

const negative =
  /\b(?:no|not|cannot|never|neither|nor|only|except|unless|without|closed|suspended|exclud\w*|ineligible|non-eligible|as (?:an? )?(?:associated )?partners?)\b|n't\b/i;

// Only these ways of saying it count. Lists of what must not be there always miss something.
const applicants =
  "(?:legal entit(?:y|ies)|applicants?|applications?|compan(?:y|ies)|organi[sz]ations?|SMEs?|start-?ups?|candidates?)";
const sayNamedCountry = new RegExp(
  `\\b(?:countries|entities|applicants) (?:being |that are |are )?eligible\\b|\\beligible (?:countries|applicants|entities)\\b|\\bto be eligible, ${applicants}\\b|\\b${applicants} (?:must|shall|have to|may|can)? ?(?:be )?(?:established|based|registered) in\\b|\\b${applicants} from [^.;]* (?:can|may) apply\\b`,
  "i",
);
const headingNamesCountries =
  /^(?:\d+[.)]? )?(?:who (?:can|may) apply|eligible (?:countries|applicants|entities|participants))\W*$/i;
const anyPlace =
  /\bany legal entity, regardless of its place of establishment\b[^.;]*\beligible to participate\b/i;
const anyEntity =
  /\bany (?:type of )?(?:legal )?(?:entity|organi[sz]ation|company) (?:may|can) (?:apply|participate)\W*$/i;
const states = String.raw`(?:an? |the |any )?(?:EU |European Union )?member states?(?: of the (?:EU|European Union))?`;
const alsoStates = String.raw`(?:, Iceland and Norway)?`;
/** What may follow: the end of the clause, or words that limit nothing. */
const end = String.raw`(?=\s*(?:$|[.;)…]|eligible for this call\b|(?:is|are|may|can) (?:eligible|apply|participate)\b))`;
const established = String.raw`\b(?:legal entit(?:y|ies)|applicants?|compan(?:y|ies)|organi[sz]ations?|SMEs?|start-?ups?|for-profit entities|European:)(?: must be| shall be| that are)?,? established (?:in|within) `;
const inMember = new RegExp(`${established}${states}${end}`, "i");
const inMemberOrAssociated = new RegExp(
  `${established}${states}${alsoStates},? (?:and|or|and/or) (?:an? |the )?(?:Horizon Europe )?associated countr(?:y|ies)(?: to Horizon Europe)?${end}`,
  "i",
);

/**
 * Does the passage say in one of the known ways that an applicant from this country may apply? In
 * doubt it does not: a wrong "yes" costs weeks, a wrong "not clear" one look at the official page.
 */
export function opensTo(
  country: string,
  programmeId: string | null,
  { quote, under }: { quote: string; under: string[] },
): boolean {
  const text = quote.replace(standardSentence, " ");
  if (anyPlace.test(text)) return true;
  if ([text, ...under].some((line) => negative.test(line.replace(/\bnon-EU\b/g, "")))) return false;
  if (anyEntity.test(text)) return true;
  if (isNamed(country, text)) {
    return sayNamedCountry.test(text) || under.some((line) => headingNamesCountries.test(line));
  }
  const both = inMemberOrAssociated.test(text);
  if (members.has(country)) return both || inMember.test(text);
  return both && associated(country, programmeId);
}

const limited =
  /\b(?:limited|restricted|reserved)\b.{0,160}\b(?:established|entit|countr|member state)|\bonly\b.{0,120}\b(?:established|based in|(?:entities|applicants|compan(?:y|ies)|organi[sz]ations) from|countr|member state)|\badditional associated countr|\b(?:established|based) in (?:one of )?the following\b|\b(?:associated )?countries (?:are|is) (?:excluded|not eligible)\b/i;
/** Who gets something from a project, or where its people work, not who applies. */
const aboutLater = /\b(?:placements?|secondments?|third part(?:y|ies)|host organi[sz]ations?)\b/i;

/** Longer than any real sentence. The patterns above get slow on endless lines. */
const LONGEST_SENTENCE = 1_500;

const sentencesOf = (text: string) =>
  text.split(/(?<=[.;])\s|\n/).filter((sentence) => sentence.length <= LONGEST_SENTENCE);

/**
 * Does a sentence limit who may take part without clearly including this country? A general
 * sentence elsewhere in the text then proves nothing.
 */
export function limitedToOthers(country: string, programmeId: string | null, text: string): boolean {
  return sentencesOf(text).some(
    (sentence) =>
      limited.test(sentence) && !opensTo(country, programmeId, { quote: sentence, under: [] }),
  );
}

/** The first sentence of a grant's text that says so. `find` looks a quote up in that text. */
export function countryPassage(
  country: string,
  programmeId: string | null,
  text: string,
  find: (quote: string) => Passage | null,
): Passage | null {
  for (const sentence of sentencesOf(text)) {
    if (!opensTo(country, programmeId, { quote: sentence, under: [] })) continue;
    if (aboutLater.test(sentence)) continue;
    const found = find(sentence.replace(/^[\s#-]+/, ""));
    // The lines above can say the opposite.
    if (found && opensTo(country, programmeId, found)) return found;
  }
  return null;
}

/** Nothing but the standard sentence, which decides nothing for this applicant. */
export const isAboutOthers = (quote: string) =>
  !/\p{L}{3}/u.test(quote.replace(standardSentence, " "));

const membersAlone =
  /\b(?:established|based|located|registered) (?:in|within)\b.{0,30}?\b(?:EU|EU-27|European Union|member states?)\b(?!.{0,60}\bassociated)|\bEEA countries\b|\bother than member states\b/i;

/**
 * What can be said when the text of a grant does not settle it. A grant that limits who may take
 * part, or names the country itself, gets no such hint, and neither does a sub-grant
 * or an EIT call, whose project makes its own rules.
 */
export function countryHint(profile: Profile, grant: Grant): string | null {
  if (grant.kind === "cascade" || grant.kind === "eit") return null;
  const { country } = profile;
  const isMember = members.has(country) && grant.programmeId === horizonEurope;
  if (!isMember && !associated(country, grant.programmeId)) return null;
  const text = `${grant.descriptionHtml} ${grant.conditionsHtml}`
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ");
  if (limited.test(text) || membersAlone.test(text) || isNamed(country, text)) return null;
  const name = countryName(country);
  const reason = isMember ? "is in the EU" : "takes part in Horizon Europe";
  return `${name} ${reason}, so organisations from ${name} can usually apply.`;
}
