// How many questions this browser has sent with the key today. Google does not tell how many are
// left, so the page counts by itself.
import { useMemo } from "react";
import { z } from "zod";
import { everydayModel, strongerModel } from "./ai/models";
import { stored } from "./browser-store";

/** What Google allows for free in a day, from AI Studio (2026-12-22). */
const freeRequests: Record<string, number> = { [everydayModel]: 500, [strongerModel]: 20 };

const count = z.object({ used: z.number(), tokens: z.number(), stopped: z.boolean() });
type Count = z.infer<typeof count>;
const usageSchema = z.object({
  /** The day in California, where Google starts a new one. */
  day: z.string(),
  /** The last four characters of the key: another key has its own count. */
  key: z.string().max(4),
  models: z.record(z.string(), count),
});
type Usage = z.infer<typeof usageSchema>;

const usage = stored<Usage | null>(
  "grants-usage",
  (raw) => usageSchema.safeParse(raw).data ?? null,
  null,
);

const californiaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" });

function nextMidnightInCalifornia(day: string): Date {
  const next = new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10);
  // Midnight there is 07:00 UTC in summer. In winter that is still 23:00 of the day before.
  const summer = new Date(`${next}T07:00:00Z`);
  return californiaDay.format(summer) === next ? summer : new Date(`${next}T08:00:00Z`);
}

const nothing: Count = { used: 0, tokens: 0, stopped: false };
const lastFour = (key: string) => key.slice(-4);

/** Of today and this key, or an empty count. */
function current(saved: Usage | null, key: string, now: Date): Usage {
  const day = californiaDay.format(now);
  return saved?.day === day && saved.key === lastFour(key)
    ? saved
    : { day, key: lastFour(key), models: {} };
}

function change(key: string, model: string, update: (before: Count) => Partial<Count>) {
  const now = current(usage.read(), key, new Date());
  const before = now.models[model] ?? nothing;
  usage.write({ ...now, models: { ...now.models, [model]: { ...before, ...update(before) } } });
}

/** Before it is sent, so that one without an answer counts too. */
export const countRequest = (key: string, model: string) =>
  change(key, model, ({ used }) => ({ used: used + 1 }));
export const countTokens = (key: string, model: string, more: number) =>
  change(key, model, ({ tokens }) => ({ tokens: tokens + more }));
/** Google said that the day is used up, whatever this browser has counted. */
export const markUsedUp = (key: string, model: string) =>
  change(key, model, () => ({ stopped: true }));

export interface UsageToday {
  limit: number;
  left: number;
  tokens: number;
  resetsAt: Date;
}

function today(saved: Usage | null, key: string, model: string, now: Date): UsageToday {
  const { day, models } = current(saved, key, now);
  const { used, tokens, stopped } = models[model] ?? nothing;
  const limit = freeRequests[model] ?? 0;
  return {
    limit,
    left: stopped ? 0 : Math.max(0, limit - used),
    tokens,
    resetsAt: nextMidnightInCalifornia(day),
  };
}
export const usageToday = (key: string, model: string, now: Date) =>
  today(usage.read(), key, model, now);

export function useUsage(key: string, model: string): UsageToday {
  const saved = usage.use();
  return useMemo(() => today(saved, key, model, new Date()), [saved, key, model]);
}
