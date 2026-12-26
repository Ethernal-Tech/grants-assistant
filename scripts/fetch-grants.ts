// Reads all current grants and writes them as files. It fails without touching the old files when
// the answer looks incomplete, so that the site keeps its last good grants.
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { areasOfNew, AT_ONCE } from "../src/lib/ai/sort";
import { fetchEitGrants } from "../src/lib/eit/client";
import type { Area } from "../src/lib/grants/areas";
import type { GrantList } from "../src/lib/data";
import type { EitResult, Grant } from "../src/lib/grants/types";
import { fetchCurrentGrants } from "../src/lib/portal/client";
import { combine, searchDown } from "./combine";
import { writeGrants } from "./write-grants";

const target = path.join(import.meta.dirname, "../public/data");
/** Kept in the repository, so that every grant is sorted only once. */
const areasFile = path.join(import.meta.dirname, "areas.json");
/** Questions to the AI in one refresh. */
const MOST_QUESTIONS = 3;

const now = new Date();
const lastList = await readFile(path.join(target, "grants.json"), "utf8")
  .then((text): GrantList => JSON.parse(text))
  .catch(() => null);
const [portal, eit] = await Promise.all([
  fetchCurrentGrants(fetch, lastList && new Date(lastList.searchDown?.topicsFrom ?? lastList.refreshedAt)),
  // The website of EIT must not stop the portal, which has nearly all grants.
  fetchEitGrants().catch((error: unknown): EitResult => {
    console.warn(`EIT could not be read: ${String(error)}`);
    return { grants: [], listed: [], complete: false, broken: true, errors: [] };
  }),
]);
for (const error of [...portal.errors, ...eit.errors]) console.warn(error);

/** What the last refresh wrote. A file that cannot be read is only missing. */
async function lastGrants(): Promise<Grant[]> {
  const folder = path.join(target, "grants");
  const files = await readdir(folder).catch(() => []);
  const read = await Promise.all(
    files.map(async (file): Promise<Grant[]> => {
      try {
        return [JSON.parse(await readFile(path.join(folder, file), "utf8"))];
      } catch {
        return [];
      }
    }),
  );
  return read.flat();
}
const { grants, kept, missedEit } = combine(portal, eit, await lastGrants(), now);
const down = searchDown(portal, lastList);

const areas: Record<string, Area[]> = JSON.parse(await readFile(areasFile, "utf8"));
const unsorted = () => grants.filter((grant) => !areas[grant.id]);
const key = process.env.GEMINI_API_KEY;
if (key) {
  // Grants without an answer must not stand before the others again and again.
  const asked = new Set<string>();
  for (let i = 0; i < MOST_QUESTIONS; i++) {
    const batch = unsorted().filter(({ id }) => !asked.has(id)).slice(0, AT_ONCE);
    if (batch.length === 0) break;
    for (const { id } of batch) asked.add(id);
    Object.assign(areas, Object.fromEntries(await areasOfNew(key, batch)));
  }
  const lines = Object.keys(areas)
    .sort()
    .map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify(areas[id])}`);
  await writeFile(areasFile, `{\n${lines.join(",\n")}\n}\n`);
}

await writeGrants(target, grants, areas, { now, missedEit, searchDown: down });
console.log(
  `${grants.length} grants written, ${grants.filter((g) => g.kind === "eit").length} from EIT, ${kept} kept from the last refresh, ${unsorted().length} without areas${down ? `, EU calls from the portal's file of ${down.topicsFrom} because its search did not answer` : ""}`,
);
