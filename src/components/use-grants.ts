"use client";

import { useEffect, useState } from "react";
import {
  loadGrant,
  loadGrants,
  loadSearchWords,
  type GrantList,
  type SearchWords,
} from "@/lib/data";
import type { Grant } from "@/lib/grants/types";

/** `failed` when a file could not be read, null while it is on its way. */
function useLoaded<T>(name: string | null, load: (name: string) => Promise<T>): T | "failed" | null {
  const [loaded, setLoaded] = useState<{ name: string; value: T | "failed" } | null>(null);
  useEffect(() => {
    if (name === null) return;
    let gone = false;
    load(name).then(
      (value) => gone || setLoaded({ name, value }),
      () => gone || setLoaded({ name, value: "failed" }),
    );
    return () => {
      gone = true;
    };
  }, [name, load]);
  // Never the grant that was open before.
  return loaded && loaded.name === name ? loaded.value : null;
}

export const useGrants = (): GrantList | "failed" | null => useLoaded("list", loadGrants);
export const useGrant = (id: string | null): Grant | "failed" | null => useLoaded(id, loadGrant);

const noWords: SearchWords = {};

/**
 * Only once somebody searches, because it is the largest file. Null while it is on its way. Without
 * it, the search still has the titles, keywords and openings.
 */
export function useSearchWords(wanted: boolean): SearchWords | null {
  const words = useLoaded(wanted ? "words" : null, loadSearchWords);
  return words === "failed" ? noWords : words;
}
