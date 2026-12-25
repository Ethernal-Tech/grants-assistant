// The grants, as files that the refresh writes and the browser reads.
import type { Area } from "./grants/areas";
import type { Grant } from "./grants/types";

/** What the list and the first question to the AI need. The rest of a grant is in its own file. */
export type GrantSummary = Omit<Grant, "descriptionHtml" | "conditionsHtml" | "documents"> & {
  /** `null` means that nobody has sorted it yet. */
  areas: Area[] | null;
  /** The title says so. The portal can go on calling it open. */
  cancelled: boolean;
  /** The start of the description, in words. */
  opening: string;
};

export interface GrantList {
  /** When the grants were read, as an ISO date and time. */
  refreshedAt: string;
  /** The website of EIT could not be read, so calls of it can be missing. */
  missedEit: boolean;
  /** The search of the portal did not answer. When the grants that it lists are from instead. */
  searchDown?: {
    /** EU calls, from a file of the portal */
    topicsFrom: string;
    /** Sub-grants and calls outside the EU, from the last refresh that could search */
    othersFrom: string;
  };
  grants: GrantSummary[];
}

/** For each grant the words of its description, once each and separated by spaces. */
export type SearchWords = Record<string, string>;

export const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** The full address of the site, which previews on other sites need. */
export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "";
/**
 * Other sites of the same owner can read what this one stores: those in the other folders of the
 * address, and on github.io also when this one is at the top. An unknown address counts as shared.
 */
export const isShared = (path: string, address: string) =>
  path !== "" || address === "" || /\.github\.io(\/|$)/.test(address);
export const isSharedAddress = isShared(basePath, siteUrl);

/** For ids from an address or a file, where anybody can write anything. */
export const isGrantId = (id: string) => /^(topic|external|cascade|eit)-[a-z0-9._-]+$/.test(id);

async function load<T>(file: string): Promise<T> {
  const response = await fetch(`${basePath}/data/${file}`);
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${file}`);
  return (await response.json()) as T;
}

/** Read once for all pages. A failed try does not stay. */
function once<T>(file: string): () => Promise<T> {
  let loaded: Promise<T> | undefined;
  return () => {
    loaded ??= load<T>(file).catch((error: unknown) => {
      loaded = undefined;
      throw error;
    });
    return loaded;
  };
}

export const loadGrants = once<GrantList>("grants.json");
export const loadSearchWords = once<SearchWords>("words.json");

const grants = new Map<string, () => Promise<Grant>>();
export function loadGrant(id: string): Promise<Grant> {
  if (!isGrantId(id)) return Promise.reject(new Error("Not an id"));
  if (!grants.has(id)) grants.set(id, once<Grant>(`grants/${id}.json`));
  return grants.get(id)!();
}
