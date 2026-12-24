// Decides what a refresh may change. What could not be read stays as it was.
import { withoutRepeats } from "../src/lib/eit/repeats";
import type { GrantList } from "../src/lib/data";
import { isLive } from "../src/lib/grants/live";
import type { EitResult, Grant, PortalResult } from "../src/lib/grants/types";

const FEWEST = 200;
/** With only a few grants of a kind, half of them can close on one day. */
const KIND_FLOOR = 10;
const EIT_FLOOR = 6;

/** Why the portal's answer cannot be trusted to say what it has withdrawn. */
function doubts({ complete, grants, seenIds, failedDetails }: PortalResult, before: Grant[]): string[] {
  const found: string[] = [];
  const listed = seenIds.length;
  if (!complete) found.push("the search did not give everything");
  if (listed < FEWEST) found.push(`only ${listed} grants are listed`);
  if (listed < before.length / 2) found.push(`${listed} grants are listed, ${before.length} were live`);
  // One search can come back empty while the others hide it in the total.
  for (const kind of ["topic", "external", "cascade"] as const) {
    const live = before.filter((grant) => grant.kind === kind).length;
    const now = seenIds.filter((id) => id.startsWith(`${kind}-`)).length;
    if (live >= KIND_FLOOR && now < live / 2) found.push(`${now} of kind ${kind} are listed, ${live} were live`);
  }
  if (failedDetails > listed / 10) found.push(`${failedDetails} of ${listed} details failed`);
  // A changed format leaves grants listed but unreadable.
  if (grants.length < listed / 2) found.push(`only ${grants.length} of ${listed} grants could be read`);
  return found;
}

/** How old the portal's grants are when its search did not answer. */
export function searchDown(
  { topicsFrom }: PortalResult,
  last: Pick<GrantList, "refreshedAt" | "searchDown"> | null,
): GrantList["searchDown"] {
  if (!topicsFrom) return undefined;
  if (!last) throw new Error("The search does not answer, and there are no earlier grants to add to.");
  return { topicsFrom, othersFrom: last.searchDown?.othersFrom ?? last.refreshedAt };
}

/** Throws when the portal's answer is not good enough to replace the last one. */
export function combine(
  portal: PortalResult,
  eit: EitResult,
  /** The grants of the last refresh. */
  last: Grant[],
  now: Date,
): { grants: Grant[]; kept: number; missedEit: boolean } {
  const before = last.filter((grant) => isLive(grant, now));
  const portalBefore = before.filter(({ kind }) => kind !== "eit");
  // Without the search nobody was asked about the other kinds, so they stay as they were.
  const [asked, notAsked] = [true, false].map((isAsked) =>
    portalBefore.filter(({ kind }) => (kind === "topic" || !portal.topicsFrom) === isAsked),
  ) as [Grant[], Grant[]];
  const reasons = doubts(portal, asked);
  if (reasons.length > 0) throw new Error(`The portal's answer cannot be used: ${reasons.join("; ")}`);

  const read = new Set(portal.grants.map(({ id }) => id));
  const listed = new Set(portal.seenIds);
  const keptPortal = asked.filter(
    // An unreadable row can be any grant, which would then look withdrawn. So would a call that is
    // newer than the file.
    ({ id }) => !read.has(id) && (listed.has(id) || portal.unreadable > 0 || portal.topicsFrom !== null),
  );
  const fromPortal = [...portal.grants, ...keptPortal, ...notAsked];

  const eitBefore = before.filter(({ kind }) => kind === "eit");
  // A shortened list looks as if the other calls were withdrawn.
  const dropped = eitBefore.length >= EIT_FLOOR && eit.listed.length < eitBefore.length / 2;
  const trusted = eit.complete && !dropped;
  const readEit = new Set(eit.grants.map(({ id }) => id));
  const listedEit = new Set(eit.listed.map(({ id }) => id));
  const keptEit = eitBefore.filter(({ id }) => !readEit.has(id) && (listedEit.has(id) || !trusted));
  const projects = fromPortal.filter(
    ({ kind, identifier }) => kind === "cascade" && /-EIT-/i.test(identifier),
  );
  const fromEit = withoutRepeats([...eit.grants, ...keptEit], projects);

  return {
    grants: [...fromPortal, ...fromEit]
      .filter((grant) => isLive(grant, now))
      .sort((a, b) => (a.id < b.id ? -1 : 1)),
    kept: keptPortal.length + keptEit.length,
    missedEit: eit.broken || dropped,
  };
}
