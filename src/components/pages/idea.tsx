"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { notice } from "@/components/ai-form";
import { IdeaDetails } from "@/components/idea/details";
import { Shell } from "@/components/shell";
import { useGrants } from "@/components/use-grants";
import { problems } from "@/lib/ai/problems";
import { useIdeas } from "@/lib/store";

export function IdeaPage() {
  const id = useSearchParams().get("id");
  const idea = useIdeas().find((one) => one.id === id);
  const list = useGrants();
  const [now] = useState(() => new Date());
  return (
    <Shell tab="match">
      <Link href="/match/" className="btn mb-4">
        Match your idea
      </Link>
      {!idea ? (
        <>
          <h1 className="giant mt-6">Idea not found</h1>
          <p className="mt-2 text-muted">Ideas are only in the browser in which they were written.</p>
        </>
      ) : list === "failed" ? (
        <p role="alert" className={notice}>
          {problems.grants}
        </p>
      ) : list === null ? (
        <p role="status">Loading the grants…</p>
      ) : (
        <IdeaDetails
          idea={idea}
          grants={list.grants}
          grantHref={(grant) => `/grant/?id=${grant}`}
          now={now}
        />
      )}
    </Shell>
  );
}
