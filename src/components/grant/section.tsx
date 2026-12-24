import type { ReactNode } from "react";

export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-16 @5xl:grid @5xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] @5xl:gap-x-12">
      {/* The margin is for the bar at the top of the side window, when an address leads here. */}
      <h2 id={id} className="scroll-mt-32 text-4xl leading-none tracking-tighter @5xl:text-5xl lg:scroll-mt-20">
        {title}
      </h2>
      {/* A container, so a table can use the full width while text stays narrow. */}
      <div className="@container mt-6 @5xl:mt-1">{children}</div>
    </section>
  );
}
