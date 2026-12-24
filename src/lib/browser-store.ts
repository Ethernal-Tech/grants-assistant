// Values that this browser keeps, for components. Nothing of it is on a server of ours.
import { useSyncExternalStore } from "react";
import { z } from "zod";

/** A date and time of this century. One that cannot be shown would break the page on every visit. */
export const savedTime = z.iso.datetime().regex(/^20/);

/** A browser can forbid storage, or have none left. */
export function attempt<T>(action: () => T, otherwise: T): T {
  try {
    return action();
  } catch {
    return otherwise;
  }
}

const listeners = new Set<() => void>();
export const changed = () => listeners.forEach((listener) => listener());

export function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab wrote something.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** One value in localStorage. `parse` gets whatever is there, so it must accept anything. */
export function stored<T>(name: string, parse: (raw: unknown) => T, empty: T) {
  let lastText: string | null = null;
  let last = empty;
  /** The same object until something changes, which React relies on. */
  function read(): T {
    const text = attempt(() => localStorage.getItem(name), null);
    if (text === lastText) return last;
    lastText = text;
    last = text === null ? empty : parse(attempt((): unknown => JSON.parse(text), null));
    return last;
  }
  /** False when the browser refused. */
  function write(value: T): boolean {
    const saved = attempt(() => {
      localStorage.setItem(name, JSON.stringify(value));
      return true;
    }, false);
    changed();
    return saved;
  }
  const use = () => useSyncExternalStore(subscribe, read, () => empty);
  return { read, write, use };
}
