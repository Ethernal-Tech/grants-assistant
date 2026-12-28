"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { countPage } from "@/lib/count";

/** Counts each page that is opened. It shows nothing. */
export function Counter() {
  const path = usePathname();
  useEffect(() => countPage(path), [path]);
  return null;
}
