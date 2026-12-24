"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { canStoreKey, forgetKey, saveKey, useKey } from "@/lib/store";
import { control, Field } from "./field";

/** The visitor's own key for Google's AI. */
export function KeyForm() {
  const key = useKey();
  const id = useId();
  const [problem, setProblem] = useState<string | null>(null);

  if (key) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p>
          Your Gemini key is{" "}
          {canStoreKey ? "saved in this browser" : "ready until you reload or close this page"} (it
          ends in {key.slice(-4)}).
        </p>
        <button type="button" className="btn btn-small" onClick={forgetKey}>
          Remove the key
        </button>
      </div>
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = String(form.get("key") ?? "").trim();
    if (!/^[!-~]{20,200}$/.test(value)) {
      setProblem("This does not look like a Gemini key. Copy it again from Google AI Studio.");
      return;
    }
    setProblem(
      saveKey(value, form.get("remember") === "on")
        ? null
        : "This browser does not allow the page to save the key.",
    );
  }

  return (
    <form onSubmit={submit} className="grid max-w-[65ch] gap-5">
      <h2 className="text-3xl leading-none tracking-tight">Your key to the AI</h2>
      <p>
        The AI runs on your own key for Google&apos;s Gemini, which takes about a minute to create.
        The key stays in this browser and goes only to Google, never to us.
      </p>
      <div className="flex flex-wrap gap-3">
        <a
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noopener noreferrer"
          className="btn"
        >
          Create a key at Google
        </a>
        <Link href="/privacy/" className="btn">
          What happens to my data
        </Link>
      </div>
      {problem && (
        <p role="alert" className="border-2 border-ink p-3 font-medium">
          {problem}
        </p>
      )}
      <Field id={id} label="Gemini API key">
        <input
          id={id}
          name="key"
          type="password"
          required
          autoComplete="off"
          spellCheck={false}
          className={control}
        />
      </Field>
      {canStoreKey ? (
        <label className="flex gap-3">
          <input type="checkbox" name="remember" className="mt-1 size-5 shrink-0" />
          <span>Remember it on this device. Otherwise it is forgotten when you close this tab.</span>
        </label>
      ) : (
        <p>It is forgotten when you reload or close this page.</p>
      )}
      <label className="flex gap-3">
        <input type="checkbox" name="terms" required className="mt-1 size-5 shrink-0" />
        <span>
          I am 18 or older. If I am in the EU, the EEA, Switzerland or the United Kingdom, my key
          belongs to a Google project with billing turned on, because Google&apos;s terms ask for
          that there. Google may then charge me for what I use.
        </span>
      </label>
      <button type="submit" className="btn btn-primary justify-self-start text-lg">
        Save the key
      </button>
    </form>
  );
}
