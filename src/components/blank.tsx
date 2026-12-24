"use client";

import { useEffect, useRef, type ComponentProps } from "react";

/**
 * A choice inside a sentence. The browser's own field lies unseen over the words, so it works like
 * any other one, and the words can be as large as the sentence.
 */
export function Blank({ label, onChange, ...props }: ComponentProps<"select"> & { label: string }) {
  const select = useRef<HTMLSelectElement>(null);
  const words = useRef<HTMLSpanElement>(null);
  const tell = () => {
    const { selectedOptions, value } = select.current!;
    words.current!.textContent = selectedOptions[0]?.label ?? "";
    words.current!.parentElement!.toggleAttribute("data-empty", value === "");
  };
  // Every time: the kept draft and the address change it too.
  useEffect(tell);
  return (
    <span className="blank">
      <span ref={words} aria-hidden="true" />
      <select
        ref={select}
        aria-label={label}
        onChange={(event) => {
          onChange?.(event);
          tell();
        }}
        {...props}
      />
    </span>
  );
}
