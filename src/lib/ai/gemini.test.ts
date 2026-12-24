import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { google, key, refuse, stubStorage } from "../testing";
import { usageToday } from "../usage";
import { askGemini } from "./gemini";
import { everydayModel, strongerModel } from "./models";

const schema = z.object({ word: z.string() });
const question = { key, prompt: "Say a word", schema };
const today = (model = everydayModel) => usageToday(key, model, new Date());

let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  stubStorage();
  vi.useFakeTimers({ now: new Date("2026-12-23T12:00:00Z") });
  log = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
/** Without waiting for the pauses between the tries. */
async function ask(changes: Partial<Parameters<typeof askGemini>[0]> = {}) {
  const answer = askGemini({ ...question, ...changes } as typeof question);
  await vi.runAllTimersAsync();
  return answer;
}

test("an answer is checked and counted, with its tokens", async () => {
  const sent = google([{ word: "yes" }]);
  expect(await ask()).toEqual({ ok: true, data: { word: "yes" } });
  expect(sent[0]!.headers["x-goog-api-key"]).toBe(key);
  expect(today()).toMatchObject({ limit: 500, left: 499, tokens: 123 });
  expect(today(strongerModel).left).toBe(20);
});

test("an answer of another shape is none, and its tokens count", async () => {
  google([{ word: 5 }]);
  expect(await ask()).toMatchObject({ ok: false, reason: "failed" });
  expect(today()).toMatchObject({ left: 499, tokens: 123 });
});

test.each([
  [refuse(429, "quota_exceeded"), "used-up"],
  [refuse(429, "rate_limit_exceeded"), "limit"],
  [refuse(403, "permission_denied"), "key"],
  [Response.json([{ error: { status: "API_KEY_INVALID" } }], { status: 400 }), "key"],
  [refuse(400, "bad_request"), "failed"],
])("a refusal is told apart: %#", async (reply, reason) => {
  const sent = google([reply]);
  expect(await ask()).toMatchObject({ ok: false, reason });
  // Trying again would not help.
  expect(sent).toHaveLength(1);
});

test("a used-up day stops the count of its model only", async () => {
  google([refuse(429, "quota_exceeded")]);
  await ask();
  expect(today().left).toBe(0);
  expect(today(strongerModel).left).toBe(20);
});

test("an overloaded Google is tried again, and every try counts", async () => {
  const busy = () => refuse(503, "unavailable");
  expect(google([busy(), busy(), { word: "yes" }])).toBeDefined();
  expect(await ask()).toMatchObject({ ok: true });
  expect(today().left).toBe(497);

  const sent = google([busy(), busy(), busy(), busy(), busy()]);
  expect(await ask()).toMatchObject({ ok: false, reason: "busy" });
  expect(sent).toHaveLength(4);
  // The stronger model has few requests, so only one more try.
  const few = google([busy(), busy(), busy()]);
  await ask({ model: strongerModel });
  expect(few).toHaveLength(2);
});

test("neither the key nor the question is ever logged or told", async () => {
  google([refuse(400, `bad ${key}`)]);
  const answer = await ask();
  const told = JSON.stringify([answer, log.mock.calls]);
  expect(told).toContain("HTTP 400");
  expect(told).not.toMatch(/secret|Say a word/);
});
