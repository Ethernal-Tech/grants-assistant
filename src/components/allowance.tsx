"use client";

import { useId } from "react";
import { everydayModel, strongerModel } from "@/lib/ai/models";
import { useUsage } from "@/lib/usage";

const number = new Intl.NumberFormat("en-GB");
/** In the visitor's own time. */
const time = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  day: "numeric",
  month: "long",
});

function Bar({ usageKey, model, label }: { usageKey: string; model: string; label: string }) {
  const id = useId();
  const { limit, left, tokens, resetsAt } = useUsage(usageKey, model);
  const amount = `${number.format(left)} of ${number.format(limit)}`;
  return (
    <div>
      <p id={id}>
        {label} left today: <strong className="font-semibold">{amount}</strong>
      </p>
      <progress
        className="allowance-bar mt-2"
        aria-labelledby={id}
        aria-valuetext={amount}
        max={limit}
        value={left}
      />
      <p className="mt-2 text-muted">
        Starts again on {time.format(resetsAt)}. Tokens used today: {number.format(tokens)}.
      </p>
    </div>
  );
}

/** What is left of a free key's requests today, as far as this browser knows. */
export function Allowance({ usageKey, both = false }: { usageKey: string; both?: boolean }) {
  return (
    <div data-testid="allowance" className="max-w-[55ch] space-y-4 text-sm">
      {both && <Bar usageKey={usageKey} model={strongerModel} label="Requests to the stronger AI" />}
      <Bar usageKey={usageKey} model={everydayModel} label="AI requests" />
      <p className="text-muted">
        {both && "When the stronger AI has none left, the everyday one takes over. "}
        Counted by this page, against what a free key gets in a day. Google does not tell the real
        number, and what you use elsewhere is not in it. If billing is turned on for your key, Google
        can charge for every request.
      </p>
    </div>
  );
}
