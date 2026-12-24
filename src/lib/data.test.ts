import { expect, test } from "vitest";
import { isGrantId, isShared } from "./data";

test("the key may only be stored where no other site can read it", () => {
  expect(isShared("/grants", "https://someone.github.io/grants")).toBe(true);
  expect(isShared("", "https://someone.github.io")).toBe(true);
  expect(isShared("/grants", "https://example.com/grants")).toBe(true);
  expect(isShared("", "")).toBe(true);
  expect(isShared("", "https://example.com")).toBe(false);
});

test("an id is a file name and nothing else", () => {
  expect(isGrantId("topic-horizon-cl2-2027-01-transfo-06")).toBe(true);
  for (const id of ["", "constructor", "__proto__", "topic-", "topic-a/b", "../topic-a", "topic-A"]) {
    expect(isGrantId(id), id).toBe(false);
  }
});
