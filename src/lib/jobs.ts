// Questions to the AI that are on their way. They go on when the part of the page that asked is
// closed, and a second press must not ask again.
import { useSyncExternalStore } from "react";

export type Job = { running: true } | { running: false; problem: string };

const jobs = new Map<string, Job>();
const listeners = new Set<() => void>();

function set(name: string, job: Job | null) {
  if (job) jobs.set(name, job);
  else jobs.delete(name);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const readJob = (name: string) => jobs.get(name) ?? null;
export const useJob = (name: string): Job | null =>
  useSyncExternalStore(
    subscribe,
    () => readJob(name),
    () => null,
  );

/** `work` gives null when it went well, or what to tell the visitor. Nothing happens while it runs. */
export async function runJob(name: string, work: () => Promise<string | null>): Promise<void> {
  if (jobs.get(name)?.running) return;
  set(name, { running: true });
  let problem: string | null = "That did not work. Check your connection and try again.";
  try {
    problem = await work();
  } catch {
    // It keeps the words above. The error itself could hold what was sent.
  }
  set(name, problem === null ? null : { running: false, problem });
}
