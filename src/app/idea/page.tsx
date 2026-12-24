import type { Metadata } from "next";
import { Suspense } from "react";
import { IdeaPage } from "@/components/pages/idea";
import { LoadingPage } from "@/components/shell";

export const metadata: Metadata = { title: "Grants for an idea" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingPage tab="match" />}>
      <IdeaPage />
    </Suspense>
  );
}
