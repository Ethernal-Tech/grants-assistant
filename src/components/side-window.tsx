import Link from "next/link";
import type { ReactNode } from "react";
import { SideWindowKeys } from "./side-window-keys";

/**
 * Details beside the cards. On a small screen it takes the place of the page. It is a part of the
 * page's address, so it survives a reload, can be shared, and closes with the back button.
 */
export function SideWindow({
  id,
  label,
  closeHref,
  fullHref,
  back,
  children,
}: {
  /** Of the card it belongs to. */
  id: string;
  label: string;
  closeHref: string;
  fullHref?: string;
  /** One step back inside the window. */
  back?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <aside
      id="side-window"
      aria-label={label}
      tabIndex={-1}
      className="side-window w-full border-line bg-page outline-none lg:sticky lg:top-0 lg:h-dvh lg:w-[40%] lg:shrink-0 lg:overflow-y-auto lg:border-l xl:w-[36%]"
    >
      <SideWindowKeys id={id} shown={fullHref ?? id} closeHref={closeHref} />
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-line bg-surface px-4 py-2 sm:px-6">
        <Link href={closeHref} scroll={false} className="btn">
          Close
        </Link>
        {back && (
          <Link href={back.href} scroll={false} className="btn">
            {back.label}
          </Link>
        )}
        {fullHref && (
          <Link
            href={fullHref}
            className="btn ml-auto"
          >
            Open full page
          </Link>
        )}
      </div>
      {/* The key makes new details start at their top. */}
      <div key={fullHref} className="@container px-4 pt-4 pb-10 sm:px-6">
        {children}
      </div>
    </aside>
  );
}
