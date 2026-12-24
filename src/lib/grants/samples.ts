// Made-up grants for tests, never shown to users outside them.
import { todayInBrussels } from "./live";
import type { Grant, GrantKind } from "./types";

const themes = [
  "solar storage", "water reuse", "digital health", "rural broadband", "battery recycling",
  "soil monitoring", "media literacy", "cyber security", "urban mobility", "ocean data",
  "green steel", "open hardware", "youth exchange", "language technology", "forest fires",
  "food waste", "heat pumps", "museum archives", "quantum sensors", "circular textiles",
  "farm robotics", "air quality", "civic engagement", "space weather",
];

const programmes = ["43108390", "43353764", "43251814", "43152860", "111111"];

/** Deadlines are counted in days from today in Brussels, so the samples never age. */
export function sampleGrants(now: Date): Grant[] {
  const today = Date.parse(todayInBrussels(now));
  const day = (offset: number) =>
    new Date(today + offset * 86_400_000).toISOString().slice(0, 10);

  function grant(kind: GrantKind, key: string, title: string, changes: Partial<Grant>): Grant {
    return {
      id: `${kind}-${key}`,
      kind,
      identifier: `SAMPLE-${key.toUpperCase()}`,
      title,
      callTitle: null,
      programmeId: "43108390",
      actionTypes: ["Research and Innovation Action"],
      keywords: [],
      portalStatus: "open",
      opensOn: day(-60),
      deadlines: [day(60)],
      continuous: false,
      twoStage: false,
      budgetEur: 4_000_000,
      minContributionEur: 500_000,
      maxContributionEur: 1_000_000,
      expectedGrants: 4,
      descriptionHtml: `<p>Sample description of ${title.toLowerCase()}.</p>`,
      conditionsHtml: "<p>Sample conditions: any legal entity may apply.</p>",
      documents: [{ title: "Sample guide", url: "https://example.com/guide.pdf" }],
      portalUrl: "https://ec.europa.eu/info/funding-tenders/opportunities/portal/",
      ...changes,
    };
  }

  const unknownMoney = {
    budgetEur: null,
    minContributionEur: null,
    maxContributionEur: null,
    expectedGrants: null,
  };

  const cases = [
    grant("topic", "horizon-eic-2027-accelerator-01", "EIC Accelerator sample", {
      identifier: "HORIZON-EIC-2027-ACCELERATOR-01",
      deadlines: [day(360)],
      continuous: true,
      ...unknownMoney,
    }),
    grant("topic", "due-today", "Deadline today", { deadlines: [day(0)] }),
    grant("topic", "due-yesterday", "Deadline yesterday", { deadlines: [day(-1)] }),
    grant("topic", "long-past", "Past deadlines, still marked open", {
      deadlines: [day(-400), day(-200)],
    }),
    grant("topic", "closed", "Closed by the portal", { portalStatus: "closed" }),
    grant("cascade", "no-deadline", "Rolling support for startups", {
      conditionsHtml: "<p>Sample conditions: see the call document.</p>",
      callTitle: "Parent project call",
      deadlines: [],
      ...unknownMoney,
    }),
    grant("topic", "stage-two", "Second stage only", {
      twoStage: true,
      deadlines: [day(-30), day(120)],
    }),
    grant("topic", "two-stage-early", "Both stages ahead", {
      twoStage: true,
      deadlines: [day(30), day(180)],
    }),
    grant("topic", "cut-offs", "Several cut-off dates", {
      deadlines: [day(-90), day(45), day(200)],
    }),
    grant("external", "forthcoming", "Partnership not yet open", {
      programmeId: "111111",
      portalStatus: "forthcoming",
      opensOn: day(20),
      deadlines: [day(90)],
      budgetEur: null,
    }),
    grant("external", "unlisted", "Programme without a name", {
      programmeId: "99999999",
      opensOn: null,
    }),
    grant("cascade", "no-programme", "Sub-grant without a programme", {
      programmeId: null,
      actionTypes: [],
      documents: [],
      ...unknownMoney,
    }),
  ];

  const themed = themes.map((theme, i) => {
    const kind = (["topic", "cascade", "external"] as const)[i % 3]!;
    return grant(kind, `theme-${i + 1}`, `Funding for ${theme}`, {
      programmeId: programmes[i % programmes.length]!,
      keywords: theme.split(" "),
      opensOn: day(-i - 1),
      deadlines: [day(7 + i * 5)],
      budgetEur: i % 6 === 0 ? null : (i + 1) * 500_000,
    });
  });

  return [...cases, ...themed];
}
