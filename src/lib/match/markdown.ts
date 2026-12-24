import type { GrantSummary } from "../data";
import { formatDate, formatFunding, kindLabels } from "../grants/format";
import { entryNote, nextDeadline, todayInBrussels } from "../grants/live";
import { programmeName } from "../grants/programmes";
import type { Idea } from "../store";
import { profileFacts } from "./profile";

export const warning =
  "Written by AI from the official texts. This is not legal or financial advice. Check every condition on the official page before you decide.";

/**
 * One line in which nothing counts as formatting, a link or HTML. Many programs make a link of a
 * bare address even when it is escaped, so it gets a space.
 */
const plain = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/:\/\//g, ": //")
    .replace(/\bwww\./gi, "www .")
    .replace(/[\\`*_{}[\]()<>#|!~]/g, "\\$&");
/** Such a character would end the link early. */
const address = (url: string) => {
  if (!/^https?:\/\//i.test(url)) return null;
  return url.replace(/[\s()<>\\]/g, encodeURIComponent).replaceAll("(", "%28").replaceAll(")", "%29");
};
const under = ({ quote, under: lines }: { quote: string | null; under: string[] }) =>
  quote === null
    ? "Not clear from the text. Check the official page."
    : `${[...lines, quote].map((text) => `“${plain(text)}”`).join(" › ")}`;

function link(grant: GrantSummary): string {
  const url = address(grant.portalUrl);
  return url ? `<${url}>` : "Not published";
}

/** Of an idea from a file, which anybody can have written. */
export const importedNote =
  "This idea came from a file. Its quotes were not compared with the official texts again.";

/** The saved file. A grant that has left the list since keeps only its title. */
export function matchMarkdown(idea: Idea, grants: Map<string, GrantSummary>, now: Date): string {
  const { profile, result, titles } = idea;
  const gone = (id: string) => `${plain(titles[id] ?? id)}: this grant has closed since.`;
  const lines = [
    "# EU grants for an idea",
    "",
    `Found on ${formatDate(todayInBrussels(new Date(idea.createdAt)))}`,
    "",
    `**${warning}**`,
    "",
    ...(idea.imported ? [importedNote, ""] : []),
    "## Profile",
    "",
    ...profileFacts(profile).map(([label, value]) => `- ${label}: ${plain(value)}`),
    `- The idea: ${plain(profile.description)}`,
    "",
    "## Grants",
    "",
  ];
  if (result.suggestions.length === 0) lines.push("No current grant fits this idea.", "");
  result.suggestions.forEach((item, i) => {
    const grant = grants.get(item.grantId);
    if (!grant) {
      lines.push(`### ${i + 1}. ${gone(item.grantId)}`, "");
      return;
    }
    const deadline = nextDeadline(grant, now);
    const note = entryNote(grant, now);
    const hint = item.canApply === "unclear" && item.hint;
    lines.push(
      `### ${i + 1}. ${plain(grant.title)}`,
      "",
      ...(note ? [`**${note}**`, ""] : []),
      `- Programme: ${plain(programmeName(grant.programmeId))}, ${kindLabels[grant.kind]}`,
      `- Fit: ${item.fit === "good" ? "Good" : "Partial"}`,
      `- Why it fits: ${plain(item.why)}`,
      `- Funding per project: ${formatFunding(grant.minContributionEur, grant.maxContributionEur)}`,
      `- Next deadline: ${deadline ? formatDate(deadline) : "Not published"}`,
      `- Who may apply: ${under(item)}${hint ? ` ${plain(hint)}` : ""}`,
      ...(item.watchOut ? [`- Watch out: ${plain(item.watchOut)}`] : []),
      `- Next step: ${plain(item.nextStep)}`,
      `- Official page: ${link(grant)}`,
      "",
    );
  });
  if (result.excluded.length > 0) {
    lines.push("## They fit the idea, but you cannot apply", "");
    for (const item of result.excluded) {
      const grant = grants.get(item.grantId);
      lines.push(
        grant
          ? `- ${plain(grant.title)}: ${under(item)} ${link(grant)}`
          : `- ${gone(item.grantId)}`,
      );
    }
    lines.push("");
  }
  lines.push("Grant data: © European Union, CC BY 4.0, and European Institute of Innovation and Technology (EIT), simplified by Ethernal", "");
  return lines.join("\n");
}
