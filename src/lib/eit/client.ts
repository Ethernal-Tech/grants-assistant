// Reads the calls that the European Institute of Innovation and Technology lists on its website.
// It offers no feed, so this reads its pages. Its legal notice allows reuse that names the source.
import { DomUtils, parseDocument } from "htmlparser2";
import { todayInBrussels } from "../grants/live";
import type { EitResult, Grant, GrantDocument } from "../grants/types";
import { cleanHtml } from "../portal/html";

const SITE = "https://www.eit.europa.eu";
const LIST = `${SITE}/our-activities/opportunities`;
const horizonEurope = "43108390";
/** The site refuses for a while when pages are asked for faster than this. */
const PAUSE_MS = 3_000;
const REFUSED_MS = 15_000;
const ATTEMPTS = 3;
const REQUEST_MS = 30_000;
// It must not hold up the grants of the portal.
const TOTAL_MS = 3.5 * 60_000;
// Far above what the site has, so that a broken page cannot stall the refresh of the portal.
const MOST_BYTES = 2_000_000;
const MOST_CALLS = 200;
const LONGEST_TITLE = 500;
const LONGEST_TEXT = 200_000;
const MOST_LINKS = 50;

type Nodes = ReturnType<typeof parseDocument>["children"];
type Element = ReturnType<typeof DomUtils.getElementsByTagName>[number];

const withClass = (name: string, nodes: Nodes): Element[] =>
  // `getElementsByClassName` compares the whole attribute.
  DomUtils.findAll((node) => (node.attribs.class ?? "").split(/\s+/).includes(name), nodes);
const words = (node: Element | undefined) =>
  node ? DomUtils.textContent(node).replace(/\s+/g, " ").trim() : "";

/** The site writes 15/01/2027, with the hour behind it. `null` when there is none. */
function day(node: Element | undefined): string | null {
  const text = words(node);
  if (!text) return null;
  const [, d, m, y] = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(text) ?? [];
  const date = `${y}-${m}-${d}`;
  if (!y || Number.isNaN(Date.parse(date))) throw new Error("unexpected date");
  return date;
}

async function limitedText(response: Response): Promise<string> {
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  for await (const chunk of response.body ?? []) {
    bytes += chunk.length;
    if (bytes > MOST_BYTES) throw new Error("the page is too large");
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

interface Listed {
  slug: string;
  title: string;
  opensOn: string | null;
  deadline: string | null;
}

/** The address keeps its capitals, because the site could refuse another spelling. */
const idOf = (slug: string) => `eit-${slug.toLowerCase()}`;

/** `null` stands for a call that is there but cannot be read. */
export function readList(html: string): (Listed | null)[] {
  const teasers = withClass("teaser-title", parseDocument(html).children);
  if (teasers.length > MOST_CALLS) throw new Error("the list is too long");
  return teasers.map((teaser) => {
    try {
      const [link] = DomUtils.getElementsByTagName("a", teaser);
      const slug = /^\/our-activities\/opportunities\/([a-z0-9][a-z0-9._-]{0,199})$/i.exec(link?.attribs.href ?? "")?.[1];
      const title = words(link);
      if (!slug || !title || title.length > LONGEST_TITLE) return null;
      const row = teaser.parent!.children;
      return {
        slug,
        title,
        opensOn: day(withClass("start-date", row)[0]),
        deadline: day(withClass("end-date", row)[0]),
      };
    } catch {
      return null;
    }
  });
}

/** The text of a call and its links to the application form. */
export function readDetail(html: string): { descriptionHtml: string; documents: GrantDocument[] } {
  const [article] = withClass("node--type-eit-opportunity", parseDocument(html).children).filter(
    (node) => node.name === "article",
  );
  const [body] = article ? withClass("field--name-body", [article]) : [];
  const descriptionHtml = body ? cleanHtml(DomUtils.getInnerHTML(body), SITE) : "";
  if (!descriptionHtml) throw new Error("the page has no text");
  if (descriptionHtml.length > LONGEST_TEXT) throw new Error("the text is too long");
  const [field] = withClass("field--name-field-opportunity-external-urls", [article!]);
  const documents = (field ? DomUtils.getElementsByTagName("a", field, true, MOST_LINKS) : [])
    .map((link) => ({
      title: words(link),
      url: (link.attribs.href ?? "").replace(/^\/(?!\/)/, `${SITE}/`),
    }))
    .filter(({ title, url }) => title && /^https?:\/\//i.test(url));
  return { descriptionHtml, documents };
}

/** Throws when the list cannot be read. */
export async function fetchEitGrants(fetchFn: typeof fetch = fetch): Promise<EitResult> {
  const stopAt = Date.now() + TOTAL_MS;
  const wait = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, Math.max(0, Math.min(ms, stopAt - Date.now()))));

  async function getPage(url: string): Promise<string> {
    for (let attempt = 1; ; attempt++) {
      const left = stopAt - Date.now();
      if (left <= 0) throw new Error("the time limit was reached");
      // Not AbortSignal.timeout, whose clock tests cannot drive.
      const controller = new AbortController();
      const timer = setTimeout(
        () => controller.abort(new Error("the request timed out")),
        Math.min(REQUEST_MS, left),
      );
      let pause = PAUSE_MS;
      try {
        const response = await fetchFn(url, { signal: controller.signal, redirect: "error" });
        if (response.status === 429) pause = REFUSED_MS;
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await limitedText(response);
      } catch (error) {
        if (attempt === ATTEMPTS) throw error;
        await wait(pause);
      } finally {
        clearTimeout(timer);
      }
    }
  }

  const listPage = await getPage(LIST);
  const listed = readList(listPage);
  // A new page design looks the same as no calls, and the site has always had some.
  if (listed.length === 0) throw new Error("no calls were found on the list page");

  const today = todayInBrussels(new Date());
  const calls = listed.filter((call) => call !== null);
  // One call may have no deadline, but all of them only when the site marks them otherwise. Past
  // calls would then look open.
  if (calls.length > 0 && calls.every(({ deadline }) => deadline === null)) {
    throw new Error("no deadlines were found on the list page");
  }
  const current = calls.filter(({ deadline }) => deadline === null || deadline >= today);
  const errors: string[] = [];
  const unread = listed.length - calls.length;
  if (unread > 0) errors.push(`${unread} of ${listed.length} listed calls could not be read`);

  // The site shows all calls on one page. Should that change, nothing may look withdrawn.
  const more = /\brel="next"/.test(listPage);
  if (more) errors.push("the list has more than one page");

  const grants: Grant[] = [];
  for (const { slug, title, opensOn, deadline } of current) {
    await wait(PAUSE_MS);
    const portalUrl = `${LIST}/${slug}`;
    try {
      grants.push({
        id: idOf(slug),
        kind: "eit",
        identifier: slug,
        title,
        callTitle: null,
        programmeId: horizonEurope,
        actionTypes: [],
        keywords: [],
        portalStatus: opensOn !== null && opensOn > today ? "forthcoming" : "open",
        opensOn,
        deadlines: deadline === null ? [] : [deadline],
        continuous: false,
        twoStage: false,
        budgetEur: null,
        minContributionEur: null,
        maxContributionEur: null,
        expectedGrants: null,
        conditionsHtml: "",
        portalUrl,
        ...readDetail(await getPage(portalUrl)),
      });
    } catch (error) {
      errors.push(`${slug}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return {
    grants,
    listed: current.map(({ slug, title, deadline }) => ({
      id: idOf(slug),
      title,
      deadlines: deadline === null ? [] : [deadline],
    })),
    complete: unread === 0 && !more,
    // One refused page is no reason to worry, a new page design is.
    broken: more || unread > listed.length / 2 || grants.length < current.length / 2,
    errors,
  };
}
