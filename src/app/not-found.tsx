import Link from "next/link";
import { Shell } from "@/components/shell";

export default function NotFound() {
  return (
    <Shell>
      <h1 className="giant giant-word mt-8">Page not found</h1>
      <p className="mt-6 mb-6 max-w-[55ch] text-xl">There is no page at this address.</p>
      <Link href="/" className="btn">
        All grants
      </Link>
    </Shell>
  );
}
