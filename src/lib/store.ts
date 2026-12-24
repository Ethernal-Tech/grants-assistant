// The visitor's key and ideas.
import { useSyncExternalStore } from "react";
import { z } from "zod";
import { resultSchema } from "./ai/match";
import { advice } from "./ai/prompt";
import { attempt, changed, savedTime, stored, subscribe } from "./browser-store";
import { isGrantId, isSharedAddress } from "./data";
import { profileSchema } from "./match/profile";
import { forgetChecks, makeRoom } from "./written";

const KEY = "grants-gemini-key";
export const MOST_IDEAS = 50;

/** On a shared address the key is only in memory, and gone after a reload. */
export const canStoreKey = !isSharedAddress;
let keyInMemory: string | null = null;

const removeStoredKey = () =>
  attempt(() => {
    sessionStorage.removeItem(KEY);
    localStorage.removeItem(KEY);
  }, undefined);
// An earlier version, or the same address before it was shared, may have stored one.
if (!canStoreKey && typeof window !== "undefined") removeStoredKey();

const readKey = () =>
  canStoreKey
    ? attempt(() => sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY), null)
    : keyInMemory;
export const useKey = () => useSyncExternalStore(subscribe, readKey, () => null);

/** `remember` keeps it after the tab is closed. False when the browser refused. */
export function saveKey(key: string, remember: boolean): boolean {
  if (!canStoreKey) {
    keyInMemory = key;
    changed();
    return true;
  }
  const saved = attempt(() => {
    sessionStorage.removeItem(KEY);
    localStorage.removeItem(KEY);
    (remember ? localStorage : sessionStorage).setItem(KEY, key);
    return true;
  }, false);
  changed();
  return saved;
}

export function forgetKey(): void {
  keyInMemory = null;
  removeStoredKey();
  changed();
}

const ideaSchema = z.object({
  id: z.string().regex(/^[\w-]{1,64}$/),
  createdAt: savedTime,
  profile: profileSchema,
  result: resultSchema,
  /** The titles then, because a closed grant leaves the list. */
  titles: z.record(z.string().refine(isGrantId), z.string().max(1_000)),
  /** From a file, which anybody can have written. */
  imported: z.boolean().default(false),
});
export type Idea = z.infer<typeof ideaSchema>;

/** One that this version cannot read must not hide the others. */
const readableIdeas = (raw: unknown): Idea[] =>
  Array.isArray(raw) ? raw.flatMap((idea) => ideaSchema.safeParse(idea).data ?? []) : [];

const ideas = stored<Idea[]>("grants-ideas", readableIdeas, []);
export const useIdeas = ideas.use;

/** What the AI wrote about grants can be written again; an idea with its answer comes first. */
const write = (list: Idea[]) => ideas.write(list) || makeRoom(() => ideas.write(list));

/** The page asks no new question when there are `MOST_IDEAS`, so that none is dropped here. */
export const saveIdea = (idea: Idea) => write([idea, ...ideas.read()]);

export function deleteIdea(id: string): void {
  ideas.write(ideas.read().filter((idea) => idea.id !== id));
  forgetChecks(id);
}

export const exportIdeas = () => JSON.stringify({ app: "grants-assistant", ideas: ideas.read() });

/**
 * As when the AI answers: its words must not carry an address. Quotes cannot be compared with the
 * official text here, so they lose theirs too. Only what the visitor wrote stays as it is.
 */
function fromFile(idea: Idea): Idea {
  // Cut first: looking for addresses in an endless word takes forever.
  const clean = (text: string) => advice(text.slice(0, 2_000));
  const passage = ({ quote, under }: { quote: string | null; under: string[] }) => ({
    quote: quote && clean(quote),
    under: under.map(clean),
  });
  const excluded = idea.result.excluded.map((item) => ({ ...item, ...passage(item) }));
  const suggestions = idea.result.suggestions.map((item) => ({
    ...item,
    ...passage(item),
    why: clean(item.why),
    nextStep: clean(item.nextStep),
    watchOut: item.watchOut && clean(item.watchOut),
    hint: item.hint && clean(item.hint),
  }));
  const titles = Object.fromEntries(
    Object.entries(idea.titles).map(([id, title]) => [id, clean(title)]),
  );
  const profile = { ...idea.profile, sector: clean(idea.profile.sector) };
  return {
    ...idea,
    imported: true,
    profile,
    titles,
    result: { ...idea.result, suggestions, excluded },
  };
}

/** Adds the ideas of a file that `exportIdeas` made. How many were new, or why none was added. */
export function importIdeas(text: string): number | "unreadable" | "refused" | "full" {
  const file = attempt((): unknown => JSON.parse(text), null);
  const given = readableIdeas((file as { ideas?: unknown } | null)?.ideas);
  if (given.length === 0) return "unreadable";
  const known = new Set(ideas.read().map(({ id }) => id));
  const fresh = [...new Map(given.map((idea) => [idea.id, fromFile(idea)])).values()].filter(
    ({ id }) => !known.has(id),
  );
  if (fresh.length === 0) return 0;
  // Never at the cost of ideas that are here already.
  if (known.size + fresh.length > MOST_IDEAS) return "full";
  const all = [...ideas.read(), ...fresh].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return write(all) ? fresh.length : "refused";
}
