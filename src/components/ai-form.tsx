"use client";

import { useId, type FormEvent, type ReactNode } from "react";
import { countQuestion, type Question } from "@/lib/count";
import { runJob, useJob } from "@/lib/jobs";
import { problems } from "@/lib/ai/problems";
import { useKey } from "@/lib/store";

export const notice = "max-w-[65ch] border-2 border-ink p-4 font-medium";

/** A form that asks the AI. It shows that it is working, stops a second press, and says what went wrong. */
export function AiForm({
  question,
  name,
  label,
  waitingText,
  className,
  ask,
  children,
  between,
}: {
  /** What is counted: the kind of question, and nothing about it. */
  question: Question;
  /** The same question has the same name on every page. */
  name: string;
  label: string;
  waitingText: string;
  className?: string;
  /** Gives null when it went well, or what to tell the visitor. */
  ask: (key: string, form: FormData) => Promise<string | null>;
  /** The fields. */
  children?: ReactNode;
  /** Before the button, but outside the form, because it has a form of its own. */
  between?: ReactNode;
}) {
  const id = useId();
  const key = useKey();
  const job = useJob(name);
  const waiting = job?.running ?? false;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (key && !waiting) countQuestion(question);
    void runJob(name, async () => (key ? ask(key, form) : problems.noKey));
  }

  return (
    <>
      <form id={id} onSubmit={submit} className={className}>
        {children}
      </form>
      {between}
      <button type="submit" form={id} aria-disabled={waiting} className="btn btn-primary btn-large">
        {label}
      </button>
      {/* Always there, because screen readers announce changes only. */}
      <p role="status" className="mt-3 text-lg">
        {waiting && waitingText}
      </p>
      {job && !job.running && (
        <p role="alert" className={`mt-2 ${notice}`}>
          {job.problem}
        </p>
      )}
    </>
  );
}
