import type { ReactNode } from "react";

export const control = "min-h-14 w-full min-w-0 border-2 border-ink bg-surface px-4 py-2 text-lg";

export function Field({
  id,
  label,
  className = "",
  children,
}: {
  id: string;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}
