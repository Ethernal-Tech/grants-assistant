import type { Metadata } from "next";
import { Suspense } from "react";
import { MatchPage } from "@/components/pages/match";
import { LoadingPage } from "@/components/shell";

export const metadata: Metadata = { title: "Match your idea" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingPage tab="match" />}>
      <MatchPage />
    </Suspense>
  );
}
