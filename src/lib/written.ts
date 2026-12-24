// What the AI wrote about a grant, kept so that the same question is not sent twice.
import { useMemo } from "react";
import { z } from "zod";
import { savedTime, stored } from "./browser-store";

const MOST = 150;

const entrySchema = z.object({
  /** Of the question: the text of the grant and our rules. */
  version: z.string(),
  writtenAt: savedTime,
  content: z.unknown(),
});
type Entry = z.infer<typeof entrySchema>;

const entries = stored<Record<string, Entry>>(
  "grants-written",
  (raw) => {
    if (typeof raw !== "object" || raw === null) return {};
    return Object.fromEntries(
      Object.entries(raw).flatMap(([name, entry]) => {
        const { data } = entrySchema.safeParse(entry);
        return data ? [[name, data]] : [];
      }),
    );
  },
  {},
);
export const readEntries = entries.read;
export const useEntries = entries.use;

/** Only to notice a change, so it need not be safe against somebody who wants two the same. */
export function versionOf(rules: number, ...parts: unknown[]): string {
  const text = JSON.stringify(parts);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  return `${rules}-${text.length}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

export const checkName = (ideaId: string, grantId: string) => `check:${ideaId}:${grantId}`;

export interface Written<T> {
  content: T;
  writtenAt: Date;
  /** The text or our rules have changed since. */
  outdated: boolean;
}

/** Null when there is none, or one that this version cannot read. */
export function useWritten<T>(name: string, schema: z.ZodType<T>, version: string): Written<T> | null {
  const entry = entries.use()[name];
  return useMemo(() => {
    if (!entry) return null;
    const { data } = schema.safeParse(entry.content);
    if (data === undefined) return null;
    const { writtenAt } = entry;
    return { content: data, writtenAt: new Date(writtenAt), outdated: entry.version !== version };
  }, [entry, schema, version]);
}

/** Drops the oldest when there are too many, or no room. False when the browser refused. */
export function saveWritten(name: string, version: string, content: unknown, now: Date): boolean {
  const others = newestFirst(entries.read()).filter(([other]) => other !== name);
  const entry: Entry = { version, writtenAt: now.toISOString(), content };
  let keep = Math.min(MOST - 1, others.length);
  for (;;) {
    if (entries.write({ [name]: entry, ...Object.fromEntries(others.slice(0, keep)) })) return true;
    if (keep === 0) return false;
    keep = Math.floor(keep / 2);
  }
}

const newestFirst = (all: Record<string, Entry>) =>
  Object.entries(all).sort(([, a], [, b]) => b.writtenAt.localeCompare(a.writtenAt));

/** Drops the oldest texts until `write` succeeds. When it never does, all of them stay. */
export function makeRoom(write: () => boolean): boolean {
  const before = entries.read();
  const all = newestFirst(before);
  for (let keep = all.length; keep > 0; ) {
    keep = Math.floor(keep / 2);
    entries.write(Object.fromEntries(all.slice(0, keep)));
    if (write()) return true;
  }
  entries.write(before);
  return false;
}
export const forgetChecks = (ideaId: string) =>
  entries.write(
    Object.fromEntries(
      Object.entries(entries.read()).filter(([name]) => !name.startsWith(checkName(ideaId, ""))),
    ),
  );
