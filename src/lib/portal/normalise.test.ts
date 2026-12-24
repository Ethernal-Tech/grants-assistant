import { expect, test } from "vitest";
import accelerator from "./fixtures/accelerator.json";
import cascade from "./fixtures/cascade.json";
import external from "./fixtures/external.json";
import topic from "./fixtures/topic.json";
import twoStage from "./fixtures/two-stage.json";
import { normalise } from "./normalise";

test("normalises a topic", () => {
  expect(normalise(topic.row, topic.detail)).toMatchObject({
    id: "topic-horizon-miss-2026-07-cross-04",
    kind: "topic",
    identifier: "HORIZON-MISS-2026-07-CROSS-04",
    title:
      "Demonstrating place-based experimentation and innovation spaces as enabling environments for scaling EU Missions",
    callTitle: "Cross-cutting activities",
    programmeId: "43108390",
    actionTypes: ["HORIZON Innovation Actions"],
    portalStatus: "open",
    opensOn: "2026-10-06",
    deadlines: ["2027-01-13"],
    continuous: false,
    twoStage: false,
    budgetEur: 3_620_000,
    minContributionEur: 1_000_000,
    maxContributionEur: 1_500_000,
    expectedGrants: 3,
    documents: [],
    portalUrl:
      "https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/topic-details/HORIZON-MISS-2026-07-CROSS-04",
  });
});

test("zero means unknown", () => {
  expect(normalise(accelerator.row, accelerator.detail)).toMatchObject({
    budgetEur: null,
    minContributionEur: null,
    maxContributionEur: null,
    expectedGrants: null,
    continuous: true,
  });
});

test("ignores other topics budgets", () => {
  // The saved map also holds the TRANSFO and HERITAGE topics of the same call.
  expect(normalise(twoStage.row, twoStage.detail)).toMatchObject({
    budgetEur: 22_000_000,
    minContributionEur: 2_000_000,
    maxContributionEur: 3_700_000,
    expectedGrants: 6,
  });
});

test("normalises cascade and external", () => {
  expect(normalise(cascade.rows[0])).toMatchObject({
    id: "cascade-10941",
    kind: "cascade",
    title: cascade.rows[0]!.metadata.caName![0],
    callTitle: "Deploying The Network of National Coordination Centres with Member States",
    budgetEur: 1_080_000,
    portalUrl:
      "https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/competitive-calls-cs/10941",
  });
  const grant = normalise(external.row);
  expect(grant).toMatchObject({
    id: "external-167264",
    kind: "external",
    identifier: "EuropeAid/167264/DD/ACT/Multi",
    budgetEur: 1_300_000,
    deadlines: [],
    portalUrl:
      "https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/prospect-details/167264PROSPECTSEN",
  });
  expect(grant.documents).toHaveLength(4);
  expect(grant.documents[0]).toEqual({
    title: "letter to NCP",
    url: "https://webgate.ec.europa.eu/prospect/internal/noauth/externalDocumentDownload.htm?id=976669&lang=EN",
  });
});

test("drops unsafe document urls", () => {
  const row = structuredClone(external.row);
  row.metadata.publicationDocuments = [
    JSON.stringify(
      ["javascript:alert(1)", "data:text/html,x", "ftp://example.org/a", "/relative", "https://example.org/ok"].map(
        (docUrl) => ({ nameDoc: docUrl, docUrl }),
      ),
    ),
  ];

  expect(normalise(row).documents).toEqual([
    { title: "https://example.org/ok", url: "https://example.org/ok" },
  ]);
});

test("sibling cascade calls stay separate", () => {
  const [a, b] = cascade.rows.map((row) => normalise(row));

  expect(cascade.rows[0]!.url).toBe(cascade.rows[1]!.url);
  expect(a!.id).not.toBe(b!.id);
  expect(a!.title).not.toBe(b!.title);
  expect(a!.portalUrl).not.toBe(b!.portalUrl);
});

test("only euro budgets are kept", () => {
  for (const saved of [cascade.rows[0]!, external.row]) {
    const row = { ...saved, metadata: { ...saved.metadata, currency: ["USD"] } };

    expect(normalise(row).budgetEur).toBeNull();
  }
});

test("an unclosed comment stays in its field", () => {
  const saved = cascade.rows[0]!;
  const metadata = {
    ...saved.metadata,
    description: ["<p>First</p><!--"],
    furtherInformation: ["<p>Second</p>"],
  };

  expect(normalise({ ...saved, metadata }).descriptionHtml).toBe("<p>First</p><p>Second</p>");
});

test("keeps both stages", () => {
  expect(normalise(twoStage.row, twoStage.detail)).toMatchObject({
    twoStage: true,
    deadlines: ["2027-05-04", "2027-09-30"],
  });
});

test("rejects dates the calendar does not have", () => {
  const withMetadata = (changes: Record<string, string[]>) => ({
    ...topic.row,
    metadata: { ...topic.row.metadata, ...changes },
  });

  for (const date of ["2027-13-01", "2027-02-30", "2027-00-10"]) {
    const value = [`${date}T00:00:00.000+0000`];
    expect(() => normalise(withMetadata({ startDate: value })), date).toThrow("unreadable date");
    expect(() => normalise(withMetadata({ deadlineDate: value })), date).toThrow("unreadable date");
  }
  expect(normalise(withMetadata({ deadlineDate: ["2028-02-29T17:00:00.000+0000"] }))).toMatchObject({
    deadlines: ["2028-02-29"],
  });
});
