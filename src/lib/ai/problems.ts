import type { NoAnswer } from "./gemini";

export const problems: Record<NoAnswer | "noKey" | "invalid" | "grants" | "storage" | "full", string> = {
  noKey: "Add your Gemini key first. What you wrote stays.",
  key: "Google refused your key. Remove it, and add a new one from Google AI Studio.",
  "used-up": "Your key has no free requests left for today. Google gives new ones every day.",
  limit: "Your key has reached its limit for one minute. Wait a minute and try again.",
  busy: "Google's AI is overloaded right now, for everybody. Your key is fine. Try again in a few minutes.",
  failed: "The AI gave no usable answer. You can try again.",
  invalid: "Some answers were missing or too long, so nothing was sent.",
  grants: "The grants could not be loaded. Check your connection and try again.",
  full: "This page keeps 50 ideas. Save them to a file and delete one first. Nothing was sent.",
  storage: "This browser does not allow the page to save the answer.",
};

/** The code in brackets helps whoever is asked for help. */
export const problemText = ({ reason, detail }: { reason: NoAnswer; detail: string }) =>
  `${problems[reason]} (${detail})`;
