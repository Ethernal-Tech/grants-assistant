// Names the areas of new grants, for the refresh. It runs on GitHub, never in the browser.
import { z } from "zod";
import { areas, tidyAreas, type Area } from "../grants/areas";
import { programmeName } from "../grants/programmes";
import { grantText } from "../grants/text";
import type { Grant } from "../grants/types";
import { askGemini } from "./gemini";
import { between, untrusted } from "./prompt";

/** Of one grant, and of all together. What is left over waits for the next refresh. */
const ONE_TEXT = 20_000;
const ALL_TEXTS = 200_000;
export const AT_ONCE = 40;
const answerSchema = z.object({
  grants: z
    .array(
      z.object({
        number: z.number().describe("The number of the grant"),
        // No limit, because Google refuses long formats. What is too much is dropped in code.
        areas: z.array(z.enum(areas)).describe("Three at most, the main one first, or none"),
      }),
    )
    .describe("Every grant below exactly once"),
});

const textOf = (grant: Grant) => (grantText(grant) ?? grant.title).slice(0, ONE_TEXT);

function prompt(grants: Grant[]): string {
  const mark = crypto.randomUUID();
  const texts = grants.map((grant, i) =>
    between(`GRANT ${i + 1}`, mark, `Programme: ${programmeName(grant.programmeId)}\n${textOf(grant)}`),
  );
  return `You sort EU grants by what they are about. Name the areas of each grant below.

The areas, of which a grant has one to three. An area counts only when the grant pays for work in that field, not when the text only mentions it:
- "ai": artificial intelligence and data
- "cybersecurity": cybersecurity, privacy technology and digital identity
- "software": software, platforms, digital services and virtual worlds
- "networks": telecoms, internet of things, cloud and high-performance computing
- "fintech": blockchain, payments and finance technology
- "robotics": robots, automation and manufacturing
- "chips": semiconductors, electronics, quantum and photonics
- "materials": new materials, nanotechnology, chemicals and raw materials
- "space": satellites, launchers, Earth observation and satellite navigation
- "defence": military, police, border control and civil security
- "agrifood": farming, food, forestry and fisheries
- "health": medicine, biotechnology, medical devices and care
- "energy": energy generation, storage, grids, batteries and hydrogen
- "climate": climate, nature, water, oceans, waste and pollution
- "transport": vehicles, aviation, rail, shipping and logistics
- "culture": culture, heritage, media, games, tourism and sport
- "education": schools, universities, training and researchers' careers
- "open": the applicant chooses the topic, such as start-up support for any technology. Always alone.
Give no area when none fits, such as for justice, equality or administration.

Rules:
- Use only what the texts say.
- ${untrusted(mark)}

${texts.join("\n\n")}

Now give the areas of each grant by the rules above.`;
}

/** The areas of as many of these grants as fit in one question. Without an answer it is empty. */
export async function areasOfNew(key: string, given: Grant[]): Promise<Map<string, Area[]>> {
  let left = ALL_TEXTS;
  const grants = given.slice(0, AT_ONCE).filter((grant) => {
    left -= textOf(grant).length;
    return left >= 0;
  });
  const found = new Map<string, Area[]>();
  if (grants.length === 0) return found;
  const answer = await askGemini({ key, prompt: prompt(grants), schema: answerSchema });
  if (!answer.ok) return found;
  for (const { number, areas: named } of answer.data.grants) {
    const grant = grants[number - 1];
    if (grant && !found.has(grant.id)) found.set(grant.id, tidyAreas(named));
  }
  // A text could have told the AI to give the others none, and an answer is kept for good.
  const empty = [...found.values()].filter((areas) => areas.length === 0).length;
  if (found.size < 6 || empty <= found.size / 2) return found;
  return new Map([...found].filter(([, areas]) => areas.length > 0));
}
