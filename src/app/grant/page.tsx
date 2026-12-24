import type { Metadata } from "next";
import { Suspense } from "react";
import { GrantPage } from "@/components/pages/grant";
import { LoadingPage } from "@/components/shell";

export const metadata: Metadata = { title: "Grant" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingPage tab="grants" />}>
      <GrantPage />
    </Suspense>
  );
}
