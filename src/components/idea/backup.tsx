"use client";

import { useState, type ChangeEvent } from "react";
import { exportIdeas, importIdeas } from "@/lib/store";
import { download } from "./download";

const LARGEST = 5_000_000;
const refusals = {
  unreadable: "This file has no ideas that this page can read.",
  refused: "This browser does not allow the page to save the ideas.",
  full: "There is no room for all of them. The page keeps 50 ideas, so delete some first.",
};

/** The ideas are only in this browser, so this is how they get to another one. */
export function Backup({ hasIdeas }: { hasIdeas: boolean }) {
  const [message, setMessage] = useState("");

  async function read(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const text = file.size > LARGEST ? "" : await file.text().catch(() => "");
    // Otherwise the same file could not be chosen again.
    input.value = "";
    const added = importIdeas(text);
    if (typeof added === "string") setMessage(refusals[added]);
    else if (added === 0) setMessage("All ideas of this file are here already.");
    else setMessage(added === 1 ? "1 idea was added." : `${added} ideas were added.`);
  }

  return (
    <div className="mt-6 flex flex-wrap items-center gap-3">
      {hasIdeas && (
        <button
          type="button"
          className="btn"
          onClick={() => download("grants-ideas.json", "application/json", exportIdeas())}
        >
          Save all ideas to a file
        </button>
      )}
      <label className="btn has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-link">
        Add ideas from a file
        <input type="file" accept=".json,application/json" className="sr-only" onChange={read} />
      </label>
      <p role="status">{message}</p>
    </div>
  );
}
