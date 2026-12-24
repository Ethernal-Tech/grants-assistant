// Helpers for tests, never used by the page.
import { vi } from "vitest";
import type { GrantSummary } from "./data";
import { sampleGrants } from "./grants/samples";
import { htmlToText } from "./grants/text";
import type { Grant } from "./grants/types";
import type { Profile } from "./match/profile";

export const key = "a-secret-key-1234";
export const profile: Profile = {
  organisation: "startup",
  country: "RS",
  sector: "Museums",
  stage: "prototype",
  funding: "500k",
  description: "A tool that finds damage in old paintings.",
};

export const baseGrant = sampleGrants(new Date()).find(({ id }) => id === "topic-cut-offs")!;
export const summaryOf = (grant: Grant): GrantSummary => ({
  ...grant,
  areas: null,
  cancelled: false,
  opening: htmlToText(grant.descriptionHtml).replace(/\s+/g, " ").slice(0, 300),
});

export interface Sent {
  model: string;
  prompt: string;
  schema: string;
  thinking: string | undefined;
  headers: Record<string, string>;
}
/** Stands in for Google and for the files of the grants. Notes every question to Google. */
export function google(replies: (object | Response)[], grants: Grant[] = []): Sent[] {
  const sent: Sent[] = [];
  vi.stubGlobal("fetch", async (address: string, init?: RequestInit) => {
    if (!address.startsWith("https://generativelanguage.googleapis.com/")) {
      const grant = grants.find(({ id }) => address === `/data/grants/${id}.json`);
      return grant ? Response.json(grant) : new Response("", { status: 404 });
    }
    const body = JSON.parse(init!.body as string);
    sent.push({
      model: body.model,
      prompt: body.input[0].text,
      schema: JSON.stringify(body.response_format.schema),
      thinking: body.generation_config?.thinking_level,
      headers: init!.headers as Record<string, string>,
    });
    const reply = replies.shift();
    if (!reply) throw new Error("one question too many");
    if (reply instanceof Response) return reply;
    return Response.json({
      status: "completed",
      steps: [{ type: "model_output", content: [{ type: "text", text: JSON.stringify(reply) }] }],
      usage: { total_input_tokens: 100, total_output_tokens: 20, total_thought_tokens: 3 },
    });
  });
  return sent;
}
export const refuse = (status: number, code: string) =>
  Response.json({ error: { code } }, { status });

/** Browser storage that can be full. */
export function stubStorage(room = Infinity): Map<string, string> {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (name: string) => values.get(name) ?? null,
    setItem: (name: string, value: string) => {
      if (value.length > room) throw new Error("full");
      values.set(name, value);
    },
    removeItem: (name: string) => values.delete(name),
  });
  return values;
}
