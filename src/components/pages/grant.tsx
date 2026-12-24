"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { GrantDetails } from "@/components/grant/details";
import { BackLink } from "@/components/grant/facts";
import { Shell } from "@/components/shell";
import { useGrants } from "@/components/use-grants";

export function GrantPage() {
  const id = useSearchParams().get("id") ?? "";
  const list = useGrants();
  const [now] = useState(() => new Date());
  const all = list && list !== "failed" ? list.grants : [];
  return (
    <Shell tab="grants">
      <div className="mb-3">
        <BackLink />
      </div>
      <GrantDetails id={id} summary={all.find((grant) => grant.id === id)} now={now} />
    </Shell>
  );
}
