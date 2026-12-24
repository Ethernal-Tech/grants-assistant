import Link from "next/link";
import type { ReactNode } from "react";
import { basePath } from "@/lib/data";

const width = "mx-auto w-full max-w-[120rem] px-4 sm:px-6 lg:px-10";

/** Page frame: header with the logo, the content, and the credit the EU licence asks for. */
export function Shell({
  tab,
  side,
  top,
  children,
}: {
  tab?: "grants" | "match";
  /** The side window, when one is open. */
  side?: ReactNode;
  /** Fills the width above the content, and goes under the header. */
  top?: ReactNode;
  children: ReactNode;
}) {
  return (
    // Always the same frame, or opening the window would build the page anew and empty its form.
    // The window slides in from outside.
    <div className="flex overflow-x-clip">
      <div className={`relative flex min-h-dvh min-w-0 flex-1 flex-col ${side ? "max-lg:hidden" : ""}`}>
        <header className={`@container ${top ? "absolute inset-x-0 top-0 z-10" : ""}`}>
          <div className={`${width} flex flex-col items-center gap-x-3 pt-3 @3xl:flex-row @3xl:justify-between`}>
            <Link href="/" className="flex items-center gap-3">
              {/* A fixed local SVG: next/image has nothing to optimise here. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`${basePath}/brand/logo-light.svg`}
                alt="Ethernal"
                width={118}
                height={40}
              />
              <span className="flex h-7 items-center border-l border-current/40 pl-3 text-lg leading-none font-semibold whitespace-nowrap">
                Grants Assistant
              </span>
            </Link>
            <nav
              aria-label="Main"
              className="flex gap-1 max-sm:w-full"
            >
              {(
                [
                  ["grants", "/", "Grants overview"],
                  ["match", "/match/", "Match your idea"],
                ] as const
              ).map(([key, href, name]) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={tab === key ? "page" : undefined}
                  className="inline-flex min-h-12 flex-1 items-center justify-center border-b-4 border-transparent px-3 font-medium whitespace-nowrap hover:border-current aria-[current]:border-link sm:px-5"
                >
                  {name}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="flex-1">
          {top}
          <div className="@container">
            <div className={`${width} py-8`}>{children}</div>
          </div>
        </main>
        <footer className="mt-16 border-t border-line text-sm text-muted">
          <div className={`${width} flex flex-wrap items-center justify-between gap-3 py-6`}>
            <p>
              Grant data:{" "}
              <a
                className="btn btn-small mx-1"
                href="https://ec.europa.eu/info/funding-tenders/opportunities/portal/"
                target="_blank"
                rel="noopener noreferrer"
              >
                © European Union, CC BY 4.0
              </a>{" "}
              and{" "}
              <a
                className="btn btn-small mx-1"
                href="https://www.eit.europa.eu/our-activities/opportunities"
                target="_blank"
                rel="noopener noreferrer"
              >
                European Institute of Innovation and Technology (EIT)
              </a>
              , simplified by Ethernal. This is not an official website of the EU.
            </p>
            <Link href="/privacy/" className="btn btn-small">
              Privacy
            </Link>
          </div>
        </footer>
      </div>
      {side}
    </div>
  );
}

/** Until the browser has read the address and its own storage. */
export function LoadingPage({ tab }: { tab?: "grants" | "match" }) {
  return (
    <Shell tab={tab}>
      <p role="status">Loading…</p>
      <noscript>This page needs JavaScript.</noscript>
    </Shell>
  );
}
