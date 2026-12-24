import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readJob, runJob } from "./jobs";
import { deleteIdea, exportIdeas, importIdeas, saveIdea, type Idea } from "./store";
import { profile, stubStorage } from "./testing";
import { countRequest, countTokens, markUsedUp, usageToday } from "./usage";
import { checkName, readEntries, saveWritten } from "./written";

let values: Map<string, string>;
beforeEach(() => {
  values = stubStorage();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const now = new Date("2026-12-23T12:00:00Z");
const idea = (id: string, day = 1): Idea => ({
  id,
  imported: false,
  createdAt: new Date(Date.UTC(2026, 11, day)).toISOString(),
  profile,
  result: { suggestions: [], excluded: [], others: [], looked: 5, read: 0, simpler: false },
  titles: {},
});
const savedIds = () => JSON.parse(exportIdeas()).ideas.map(({ id }: Idea) => id);

test("ideas go to another browser in a file, and come only once", () => {
  saveIdea(idea("a", 1));
  saveIdea(idea("b", 3));
  const file = exportIdeas();
  expect(importIdeas(file)).toBe(0);

  values = stubStorage();
  saveIdea(idea("c", 2));
  expect(importIdeas(file)).toBe(2);
  expect(savedIds()).toEqual(["b", "c", "a"]);
});

test("a file with something else changes nothing", () => {
  saveIdea(idea("a"));
  for (const file of ["", "no JSON", "[]", "null", '{"ideas":[{"id":"x"}]}', '{"ideas":5}']) {
    expect(importIdeas(file), file).toBe("unreadable");
  }
  // One that cannot be read does not hide the others.
  const bad = { ...idea("<img>"), profile: { country: "XX" } };
  expect(importIdeas(JSON.stringify({ ideas: [bad, idea("b", 2)] }))).toBe(1);
  expect(savedIds()).toEqual(["b", "a"]);
});

test("a file cannot bring addresses, or names that break the page", () => {
  const item = {
    grantId: "topic-a", canApply: "unclear", fit: "good", quote: "Apply only at evil.example", under: ["Rules of www.evil.example"],
    why: "See https://evil.example", nextStep: "Go to www.evil.example", watchOut: null,
    hint: "[Apply here](https://evil.example/x)",
  };
  const excluded = [{ grantId: "topic-c", quote: "Pay at https://evil.example", under: ["evil.example"] }];
  const from = (grantId: string) => {
    const result = { ...idea("a").result, suggestions: [{ ...item, grantId }], excluded };
    return JSON.stringify({ ideas: [{ ...idea("a"), profile: { ...profile, sector: "evil.example" }, result, titles: { "topic-b": "Pay at evil.example" } }] });
  };
  for (const id of ["constructor", "__proto__", "../x"]) expect(importIdeas(from(id))).toBe("unreadable");
  const early = { ...idea("a"), createdAt: "0001-01-01T00:00:00Z" };
  expect(importIdeas(JSON.stringify({ ideas: [early] }))).toBe("unreadable");
  expect(importIdeas(from("topic-a"))).toBe(1);
  expect(exportIdeas()).not.toContain("evil");
  expect(JSON.parse(exportIdeas()).ideas[0].imported).toBe(true);
});

test("a file never pushes out ideas that are here", () => {
  for (let i = 0; i < 49; i++) saveIdea(idea(`here-${i}`));
  expect(importIdeas(JSON.stringify({ ideas: [idea("x"), idea("y")] }))).toBe("full");
  expect(savedIds()).toHaveLength(49);
});

test("a deleted idea takes its checks along", () => {
  saveIdea(idea("a"));
  saveWritten(checkName("a", "g"), "1", {}, now);
  saveWritten(checkName("ab", "g"), "1", {}, now);
  saveWritten("summary:g", "1", {}, now);
  deleteIdea("a");
  expect(savedIds()).toEqual([]);
  expect(Object.keys(readEntries()).sort()).toEqual(["check:ab:g", "summary:g"]);
});

test("without room the oldest texts of the AI go first, and an idea before all of them", () => {
  stubStorage(1_200);
  for (let i = 0; i < 9; i++) {
    const when = new Date(now.getTime() + i * 1_000);
    expect(saveWritten(`summary:${i}`, "1", "x".repeat(200), when)).toBe(true);
  }
  const kept = Object.keys(readEntries());
  expect(kept).toContain("summary:8");
  expect(kept).not.toContain("summary:0");
  expect(saveWritten("summary:huge", "1", "x".repeat(2_000), now)).toBe(false);
});

test("an idea that does not fit at all costs no text of the AI, and one that fits only the oldest", () => {
  stubStorage(1_500);
  for (let i = 0; i < 4; i++) {
    saveWritten(`summary:${i}`, "1", "x", new Date(now.getTime() + i * 1_000));
  }
  const long = { ...profile, description: "d".repeat(1_000) };
  expect(saveIdea({ ...idea("big"), profile: long, titles: { "topic-a": "t".repeat(1_000) } })).toBe(false);
  expect(Object.keys(readEntries())).toHaveLength(4);

  // One room for both, as in a browser.
  const values = new Map<string, string>();
  const size = () => [...values.values()].join("").length;
  vi.stubGlobal("localStorage", {
    getItem: (name: string) => values.get(name) ?? null,
    setItem: (name: string, value: string) => {
      if (size() - (values.get(name)?.length ?? 0) + value.length > 2_000) throw new Error("full");
      values.set(name, value);
    },
  });
  for (let i = 0; i < 4; i++) {
    saveWritten(`summary:${i}`, "1", "x".repeat(350), new Date(now.getTime() + i * 1_000));
  }
  expect(saveIdea(idea("a"))).toBe(true);
  expect(Object.keys(readEntries())).toEqual(["summary:3", "summary:2"]);
});

test("the count belongs to one key and one day in California", () => {
  vi.useFakeTimers({ now });
  countRequest("key-aaaa", "gemini-helium");
  countTokens("key-aaaa", "gemini-helium", 500);
  const left = (key: string, when = now) => usageToday(key, "gemini-helium", when);
  expect(left("key-aaaa")).toMatchObject({ limit: 20, left: 19, tokens: 500 });
  expect(left("key-bbbb").left).toBe(20);
  // Midnight there is 09:00 in Belgrade in winter.
  expect(left("key-aaaa").resetsAt.toISOString()).toBe("2026-12-24T08:00:00.000Z");
  expect(left("key-aaaa", new Date("2026-12-24T07:59:00Z")).left).toBe(19);
  expect(left("key-aaaa", new Date("2026-12-24T08:01:00Z")).left).toBe(20);
  markUsedUp("key-aaaa", "gemini-helium");
  expect(left("key-aaaa").left).toBe(0);
  // Only the last four characters are kept.
  expect([...values.values()].join()).not.toContain("key-aaaa");
});

test("a second press does not ask again, and a problem is told until the next try", async () => {
  let finish: (problem: string | null) => void = () => {};
  const work = vi.fn(() => new Promise<string | null>((resolve) => (finish = resolve)));
  const first = runJob("x", work);
  await runJob("x", work);
  expect(work).toHaveBeenCalledTimes(1);
  expect(readJob("x")).toEqual({ running: true });
  finish("Google is busy");
  await first;
  expect(readJob("x")).toEqual({ running: false, problem: "Google is busy" });
  await runJob("x", async () => {
    throw new Error("secret");
  });
  expect(JSON.stringify(readJob("x"))).not.toContain("secret");
  await runJob("x", async () => null);
  expect(readJob("x")).toBeNull();
});
