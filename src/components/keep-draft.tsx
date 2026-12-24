"use client";

import { useEffect, useRef } from "react";

const key = "grants-idea-draft";

/**
 * Keeps the written idea in this browser tab: a reload, another page or a refused key must not empty
 * the form. Without storage it is only not kept.
 */
export function KeepDraft({ from }: { /** The idea the form started from. */ from: string }) {
  const here = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const form = here.current!.closest("form")!;
    try {
      const draft = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (draft?.from === from) {
        for (const [name, value] of Object.entries<string>(draft.fields)) {
          const field = form.elements.namedItem(name);
          if (field && "value" in field) field.value = value;
        }
      }
    } catch {
      // No storage.
    }
    const keep = () => {
      try {
        const fields = Object.fromEntries(new FormData(form));
        sessionStorage.setItem(key, JSON.stringify({ from, fields }));
      } catch {
        // No storage.
      }
    };
    form.addEventListener("input", keep);
    return () => form.removeEventListener("input", keep);
  }, [from]);

  return <span ref={here} hidden />;
}
