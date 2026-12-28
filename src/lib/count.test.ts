import { expect, test } from "vitest";
import { pageName, siteOf } from "./count";

test.each([
  ["/", "/"],
  ["/match/", "/match"],
  ["/privacy", "/privacy"],
  ["/my-secret/", "/404"],
  ["/match/more/", "/404"],
])("%s is counted as %s", (path, name) => {
  expect(pageName(path)).toBe(name);
});

test.each([
  ["https://www.linkedin.com/feed/?user=me", "https://www.linkedin.com"],
  ["android-app://com.linkedin.android/", "android-app://com.linkedin.android"],
  ["https://ethernal-tech.github.io/grants-assistant/?text=secret", null],
  ["", null],
  ["nonsense", null],
])("a visitor from %s comes from %s", (referrer, site) => {
  expect(siteOf(referrer, "ethernal-tech.github.io")).toBe(site);
});
