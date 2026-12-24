"use client";

import { useEffect, useRef } from "react";
import { maxTextLength } from "@/lib/grants/params";

/** The visitor's own typing is ahead of the address. Links and the back button are not. */
export function SearchInput({
  id,
  label,
  text,
  placeholder,
  onType,
  className,
}: {
  id: string;
  /** When no words on the page are its label. */
  label?: string;
  /** From the address. */
  text: string | undefined;
  placeholder: string;
  onType: (text: string) => void;
  className: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const field = input.current!;
    if (document.activeElement !== field) field.value = text ?? "";
  }, [text]);
  useEffect(() => {
    const leave = () => input.current?.blur();
    window.addEventListener("popstate", leave);
    return () => window.removeEventListener("popstate", leave);
  }, []);
  return (
    <input
      ref={input}
      id={id}
      aria-label={label}
      type="search"
      placeholder={placeholder}
      maxLength={maxTextLength}
      defaultValue={text ?? ""}
      onChange={({ target }) => onType(target.value)}
      className={className}
    />
  );
}
