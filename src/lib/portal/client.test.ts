import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fetchCurrentGrants } from "./client";
import cascade from "./fixtures/cascade.json";
import repeated from "./fixtures/repeated-topic.json";
import topic from "./fixtures/topic.json";
import twoStage from "./fixtures/two-stage.json";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-22T12:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

interface Portal {
  /** Pages of the topic and external query */
  topics?: unknown[][];
  /** Pages of the cascade query */
  cascades?: unknown[][];
  totalTopics?: number;
  /** `topics:2` fails the second topic page; an identifier fails that detail */
  failing?: string[];
  /** The calls of the portal's file, which is broken without them */
  file?: unknown[];
  fileChanged?: string | null;
}

/** Stands in for the endpoints of the portal. */
function portal({
  topics = [[]],
  cascades = [[]],
  totalTopics,
  failing = [],
  file,
  fileChanged = "Mon, 21 Dec 2026 15:29:53 GMT",
}: Portal) {
  return vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname.includes("topicDetails")) {
      const name = url.pathname.split("/").pop()!.replace(".json", "");
      if (failing.includes(name)) return new Response("broken", { status: 500 });
      const saved = [topic, twoStage].find((t) => t.row.metadata.identifier[0]!.toLowerCase() === name);
      return Response.json(saved?.detail ?? { TopicDetails: {} });
    }
    if (url.pathname.endsWith("/grantsTenders.json")) {
      if (!file) return new Response("broken", { status: 500 });
      // As the real one: the date only without the content.
      return init?.method === "HEAD"
        ? new Response(null, { headers: fileChanged ? { "last-modified": fileChanged } : {} })
        : Response.json({ fundingData: { GrantTenderObj: file } });
    }
    const query = await ((init!.body as FormData).get("query") as Blob).text();
    const isCascade = query.includes('"8"');
    const pages = isCascade ? cascades : topics;
    const page = Number(url.searchParams.get("pageNumber"));
    if (failing.includes(`${isCascade ? "cascades" : "topics"}:${page}`)) {
      return new Response("broken", { status: 500 });
    }
    const total = (!isCascade && totalTopics) || pages.flat().length;
    return Response.json({ totalResults: total, results: pages[page - 1] ?? [] });
  });
}

async function run(fetchFn: typeof fetch, topicsAt?: Date) {
  const result = fetchCurrentGrants(fetchFn, topicsAt);
  await vi.runAllTimersAsync();
  return result;
}

test("newest copy wins", async () => {
  const [newer, older] = repeated.rows;

  // The newer copy has only past deadlines, the older one still a future date.
  for (const rows of [
    [newer, older],
    [older, newer],
  ]) {
    const result = await run(portal({ topics: [rows] }));
    expect(result).toMatchObject({ grants: [], seenIds: [], complete: true });
  }

  const later = structuredClone(older!);
  later.metadata.esDA_IngestDate = ["2026-12-01T00:00:00.000+0100"];
  const result = await run(portal({ topics: [[later, newer]] }));
  expect(result.grants.map((g) => g.deadlines.at(-1))).toEqual(["2027-01-26"]);
});

test("a failed page is incomplete", async () => {
  const fetchFn = portal({
    topics: [[topic.row], [twoStage.row]],
    cascades: [cascade.rows],
    failing: ["topics:2"],
  });

  const result = await run(fetchFn);

  expect(result.complete).toBe(false);
  expect(result.errors).toContainEqual(expect.stringContaining("page 2: HTTP 500"));
  expect(result.seenIds).toHaveLength(1);
  const attempts = fetchFn.mock.calls.filter(([url]) => String(url).includes("pageNumber=2"));
  expect(attempts).toHaveLength(3);
});

/** A call as the portal's file has it. */
const call = {
  type: 1,
  identifier: "HORIZON-CL2-2027-02-DEMOCRACY-09-two-stage",
  title: "Open topic on reinvigorating and shielding European democracy",
  callIdentifier: "HORIZON-CL2-2027-02-TWO-STAGE",
  callTitle: "Culture, Creativity and Inclusive Society - 2027 - Two-stage",
  frameworkProgramme: { id: 43108390, abbreviation: "HORIZON" },
  topicActions: [{ id: 15850, description: "HORIZON  Research and Innovation Actions" }],
  keywords: ["Demography", "Human sciences, including research and studies"],
  status: { id: 31094501, abbreviation: "Forthcoming" },
  plannedOpeningDateLong: Date.parse("2027-03-02"),
  deadlineDatesLong: [Date.parse("2027-05-04"), Date.parse("2027-09-30")],
};

test("without the search the topics come from the file, and are the same", async () => {
  const usual = await run(portal({ topics: [[twoStage.row]] }));
  expect(usual).toMatchObject({ complete: true, topicsFrom: null });
  const closed = { ...call, identifier: "OLD-1", status: { id: 31094503 } };
  const tender = { type: 0, identifier: "NEAR/BEG/2023/EA-RP/0169", status: { id: 31094502 } };
  const past = { ...call, identifier: "PAST-1", deadlineDatesLong: [Date.parse("2026-12-21")] };
  // Each of these costs only itself.
  const odd = [
    // It must not pass for a row of the search.
    { type: 1, identifier: null, status: { id: 31094502 }, metadata: cascade.rows[0]!.metadata },
    { ...call, identifier: "../../etc/passwd" },
    { ...call, identifier: "ODD-1", deadlineDatesLong: [9e15] },
  ];
  const file = [closed, tender, past, call, ...odd, null];
  const fetchFn = portal({ failing: ["topics:1"], file });

  const result = await run(fetchFn);

  expect(result.grants).toEqual(usual.grants);
  expect(result.grants[0]).toMatchObject({ twoStage: true, deadlines: ["2027-05-04", "2027-09-30"] });
  expect(result).toMatchObject({
    complete: true,
    topicsFrom: "2026-12-21T15:29:53.000Z",
    unreadable: 3,
  });
  expect(result.seenIds).toEqual(["topic-horizon-cl2-2027-02-democracy-09-two-stage"]);
  expect(fetchFn.mock.calls.filter(([url]) => isDetail(url))).toHaveLength(1);
  // The other search is not worth waiting for.
  expect(fetchFn.mock.calls.filter(([url]) => String(url).includes("pageNumber"))).toHaveLength(3);
});

test("sub-grants that cannot be listed make the topics come from the file too", async () => {
  const fetchFn = portal({ topics: [[topic.row]], failing: ["cascades:1"], file: [call] });
  const result = await run(fetchFn);
  expect(result).toMatchObject({ complete: true, topicsFrom: "2026-12-21T15:29:53.000Z" });
  expect(result.grants.map((g) => g.identifier)).toEqual([call.identifier]);
});

test.each<[string, Partial<Portal>]>([
  [
    "it is too old (Mon, 14 Dec 2026 15:29:53 GMT)",
    { file: [call], fileChanged: "Mon, 14 Dec 2026 15:29:53 GMT" },
  ],
  ["it is too old (no date)", { file: [call], fileChanged: null }],
  ["HTTP 500", {}],
])("a file that cannot be used leaves the answer incomplete: %s", async (reason, changes) => {
  const result = await run(portal({ failing: ["topics:1"], ...changes }));
  expect(result).toMatchObject({ complete: false, topicsFrom: null, grants: [] });
  expect(result.errors).toContainEqual(`file of the portal: ${reason}`);
});

test.each<[string, Partial<Portal>, boolean]>([
  ["completely", {}, true],
  ["with a row too few", { totalTopics: 2 }, false],
])("the file is not read when the search answers %s", async (_, changes, complete) => {
  const fetchFn = portal({ topics: [[topic.row], []], file: [call], ...changes });
  expect(await run(fetchFn)).toMatchObject({ complete, topicsFrom: null });
  expect(fetchFn.mock.calls.some(([url]) => String(url).includes("grantsTenders"))).toBe(false);
});

test("a file that is older than the saved calls is not read", async () => {
  const changed = new Date("2026-12-21T15:29:53Z");
  const search = { failing: ["topics:1"], file: [call] };
  expect(await run(portal(search), changed)).toMatchObject({ complete: true });

  const fetchFn = portal(search);
  const result = await run(fetchFn, new Date(changed.getTime() + 1000));
  expect(result).toMatchObject({ complete: false, topicsFrom: null, grants: [] });
  expect(result.errors).toContainEqual(expect.stringContaining("older than the saved calls"));
  const read = fetchFn.mock.calls.filter(([url]) => String(url).includes("grantsTenders"));
  expect(read.every(([, init]) => init?.method === "HEAD")).toBe(true);
});

test("a failed detail is reported", async () => {
  const result = await run(
    portal({
      topics: [[topic.row, twoStage.row]],
      failing: ["horizon-miss-2026-07-cross-04"],
    }),
  );

  expect(result.grants.map((g) => g.id)).toEqual(["topic-horizon-cl2-2027-02-democracy-09-two-stage"]);
  expect(result.seenIds).toContain("topic-horizon-miss-2026-07-cross-04");
  expect(result).toMatchObject({ failedDetails: 1, complete: true, unreadable: 0 });
  expect(result.errors).toEqual([expect.stringContaining("topic-horizon-miss-2026-07-cross-04")]);
});

test("skips malformed rows", async () => {
  const bad = (reference: string, metadata: object) => ({ ...topic.row, reference, metadata });
  const meta = topic.row.metadata;
  const rows = [
    bad("no-id", { ...meta, identifier: [] }),
    bad("unsafe-id", { ...meta, identifier: ["../../etc/passwd"] }),
    bad("odd-shape", { ...meta, identifier: ["ODD-1"], title: "not an array" }),
    bad("bad-date", { ...meta, identifier: ["ODD-2"], deadlineDate: ["soon"] }),
    twoStage.row,
  ];

  const result = await run(portal({ topics: [rows] }));

  expect(result.grants.map((g) => g.identifier)).toEqual([twoStage.row.metadata.identifier[0]]);
  expect(result).toMatchObject({ unreadable: 2, complete: true });
  expect(result.errors).toHaveLength(4);
  // A broken row with a usable id must not look withdrawn.
  expect(result.seenIds).toEqual(expect.arrayContaining(["topic-odd-1", "topic-odd-2"]));
  expect(result.seenIds).toHaveLength(3);
});

/** A topic row of its own, built from the saved one. */
function numbered(n: number) {
  return {
    ...topic.row,
    reference: `ref-${n}`,
    metadata: { ...topic.row.metadata, identifier: [`TOPIC-${n}`] },
  };
}

const isDetail = (input: unknown) => String(input).includes("topicDetails");

/** A request that only ends when its signal aborts it. */
function hang(signal: AbortSignal) {
  return new Promise<Response>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason));
  });
}

test("old undated rows count as past", async () => {
  const undated = (n: number, startDate: string[]) => ({
    ...numbered(n),
    metadata: { ...numbered(n).metadata, deadlineDate: [], startDate },
  });
  const rows = [
    undated(1, ["2025-12-21T00:00:00.000+0000"]),
    undated(2, ["2025-12-22T00:00:00.000+0000"]),
    undated(3, []),
    // Continuous calls can rightly stay open for years.
    { ...undated(4, ["2023-01-01T00:00:00.000+0000"]) },
  ];
  Object.assign(rows[3]!.metadata, { deadlineModel: ["continuous"] });

  const result = await run(portal({ topics: [rows] }));

  expect(result.seenIds).toEqual(["topic-topic-2", "topic-topic-3", "topic-topic-4"]);
  expect(result.grants.map((g) => g.identifier).sort()).toEqual(["TOPIC-2", "TOPIC-3", "TOPIC-4"]);
  expect(result.complete).toBe(true);
});

test("a total that changes is incomplete", async () => {
  // A row withdrawn between the pages: the last one shifts out of reach and the total drops with it.
  const stub = portal({});
  const fetchFn: typeof fetch = async (input, init) => {
    const query = await ((init?.body as FormData | undefined)?.get("query") as Blob | undefined)?.text();
    if (!query || query.includes('"8"')) return stub(input, init);
    const page = Number(new URL(String(input)).searchParams.get("pageNumber"));
    return Response.json(
      page === 1
        ? { totalResults: 3, results: [numbered(1)] }
        : { totalResults: 2, results: page === 2 ? [numbered(3)] : [] },
    );
  };

  const result = await run(fetchFn);

  expect(result.complete).toBe(false);
  expect(result.errors).toContainEqual(expect.stringContaining("total changed"));
});

test("at most 4 details are in flight", async () => {
  const stub = portal({ topics: [Array.from({ length: 10 }, (_, n) => numbered(n))] });
  let inFlight = 0;
  let most = 0;
  const fetchFn: typeof fetch = async (input, init) => {
    if (!isDetail(input)) return stub(input, init);
    most = Math.max(most, ++inFlight);
    await new Promise((resolve) => setTimeout(resolve, 10));
    inFlight--;
    return stub(input, init);
  };

  const result = await run(fetchFn);

  expect(result.grants).toHaveLength(10);
  expect(most).toBe(4);
});

test("a hanging request still ends", async () => {
  const stub = portal({ topics: [[numbered(1)]] });
  const fetchFn: typeof fetch = async (input, init) =>
    isDetail(input) ? hang(init!.signal!) : stub(input, init);

  const result = await run(fetchFn);

  expect(result).toMatchObject({ failedDetails: 1, grants: [], complete: true });
});

test("a hanging answer still ends", async () => {
  const stub = portal({ topics: [[numbered(1)]] });
  const fetchFn: typeof fetch = async (input, init) =>
    isDetail(input)
      ? ({ ok: true, json: () => hang(init!.signal!) } as unknown as Response)
      : stub(input, init);

  const result = await run(fetchFn);

  expect(result).toMatchObject({ failedDetails: 1, grants: [], complete: true });
});

test("stops after 15 minutes", async () => {
  const stop = Date.now() + 15 * 60_000;
  // Three tries of a minute each for 100 topics, 4 at a time, would take more than an hour.
  const stub = portal({ topics: [Array.from({ length: 100 }, (_, n) => numbered(n))] });
  const calledAt: number[] = [];
  const fetchFn: typeof fetch = async (input, init) => {
    calledAt.push(Date.now());
    return isDetail(input) ? hang(init!.signal!) : stub(input, init);
  };

  const result = await run(fetchFn);

  expect(result.complete).toBe(false);
  expect(Math.max(...calledAt)).toBeLessThan(stop);
});

test("repeated row reveals a missing one", async () => {
  const result = await run(portal({ topics: [[topic.row], [topic.row]], totalTopics: 2 }));

  expect(result.complete).toBe(false);
  expect(result.grants).toHaveLength(1);
});
