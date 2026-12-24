import { Suspense } from "react";
import { GrantsPage } from "@/components/pages/grants";
import { LoadingPage } from "@/components/shell";

export default function Page() {
  return (
    <Suspense fallback={<LoadingPage tab="grants" />}>
      <GrantsPage />
    </Suspense>
  );
}
