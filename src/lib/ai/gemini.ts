import { z } from "zod";
import { countRequest, countTokens, markUsedUp } from "../usage";
import { everydayModel } from "./models";

const ADDRESS = "https://generativelanguage.googleapis.com/v1/interactions";
const TOTAL_MS = 90_000;
/**
 * Before each further try. When Google is overloaded, it can take a while. The later tries are only
 * for the everyday model, because the other has few requests a day.
 */
const PAUSES_MS = [2_000, 8_000, 20_000];
/** With less time left, another try would most likely be wasted. */
const SHORTEST_MS = 10_000;

/**
 * Why there is no answer: `key` when Google refuses the key, `used-up` until the daily reset,
 * `limit` when the key had too much in one minute, `busy` when Google itself is overloaded, `failed`
 * for everything else.
 */
export type NoAnswer = "key" | "used-up" | "limit" | "busy" | "failed";
/** `detail` is safe to show: never the key, the prompt or anything the model wrote. */
export type Answer<T> = { ok: true; data: T } | { ok: false; reason: NoAnswer; detail: string };

interface Question<T> {
  /** The visitor's own. It goes to Google only. */
  key: string;
  prompt: string;
  /** What the answer must look like. Google gets it too, but does not enforce all of it. */
  schema: z.ZodType<T>;
  /** The everyday model when not given. */
  model?: string;
  /** How long the model may think first. Its own default when not given. */
  thinking?: "low" | "medium";
  /** For all tries together. */
  totalMs?: number;
}

const interaction = z.object({
  status: z.string(),
  steps: z
    .array(
      z.object({
        type: z.string(),
        content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
      }),
    )
    .default([]),
});
const tokens = z.number().int().nonnegative().catch(0);
const usage = z.object({
  usage: z.object({
    total_input_tokens: tokens,
    total_output_tokens: tokens,
    total_thought_tokens: tokens,
  }),
});
const refusal = z.object({ error: z.object({ code: z.string() }) });

type Attempt<T> =
  | { ok: true; data: T; tokens?: number }
  | {
      ok: false;
      reason: NoAnswer;
      /** Safe to log: never the key, the prompt or anything the model wrote. */
      detail: string;
      serverError?: boolean;
      tokens?: number;
    };

/** Codes come from outside, so only plain words are repeated. */
const word = (text: string | undefined) => (text && /^\w{1,40}$/.test(text) ? text : "unknown");

function refusalCode(text: string): string | undefined {
  try {
    return refusal.safeParse(JSON.parse(text)).data?.error.code;
  } catch {
    return undefined;
  }
}

/** Checks the text of a finished answer. */
function read<T>(body: unknown, schema: z.ZodType<T>): Attempt<T> {
  const failed = (detail: string): Attempt<T> => ({ ok: false, reason: "failed", detail });
  const envelope = interaction.safeParse(body);
  if (!envelope.success) return failed("unexpected response");
  const { status, steps } = envelope.data;
  // `incomplete` is an answer that was cut off, `failed` one that was blocked.
  if (status !== "completed") return failed(`status ${word(status)}`);
  const text = steps
    .filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
    .join("");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return failed("the answer is not JSON");
  }
  const answer = schema.safeParse(json);
  return answer.success
    ? { ok: true, data: answer.data }
    : failed("the answer has another shape");
}

async function send<T>(
  init: RequestInit,
  schema: z.ZodType<T>,
  timeoutMs: number,
): Promise<Attempt<T>> {
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetch(ADDRESS, { ...init, signal });
    if (response.ok) {
      const body: unknown = await response.json();
      const used = usage.safeParse(body).data?.usage;
      const spent = used
        ? used.total_input_tokens + used.total_output_tokens + used.total_thought_tokens
        : 0;
      return { ...read(body, schema), tokens: spent };
    }

    const { status } = response;
    const text = await response.text().catch(() => "");
    // Google words this refusal in another shape than all others.
    if (status === 401 || status === 403 || /API_KEY_INVALID|API key not valid/i.test(text)) {
      return { ok: false, reason: "key", detail: `HTTP ${status}, key refused` };
    }
    const code = word(refusalCode(text));
    let reason: NoAnswer = "failed";
    if (status === 429) {
      reason = code === "quota_exceeded" || /per ?day/i.test(text) ? "used-up" : "limit";
    } else if (status === 503) reason = "busy";
    return { ok: false, reason, detail: `HTTP ${status}, ${code}`, serverError: status >= 500 };
  } catch {
    const detail = signal.aborted ? "timed out" : "no response";
    return { ok: false, reason: "failed", detail };
  }
}

/**
 * The only place that calls Gemini, straight from the browser. The answer is untrusted: it has the
 * right shape, but may say anything.
 */
export async function askGemini<T>({
  key,
  prompt,
  schema,
  model = everydayModel,
  thinking,
  totalMs = TOTAL_MS,
}: Question<T>): Promise<Answer<T>> {
  // Google does not document "$schema"; undefined leaves it out.
  const jsonSchema = { ...z.toJSONSchema(schema, { io: "input" }), $schema: undefined };
  const init: RequestInit = {
    method: "POST",
    // A redirect would take the key along to another address.
    redirect: "error",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({
      model,
      input: [{ type: "text", text: prompt }],
      // Otherwise Google keeps the question and the answer for later requests to build on.
      store: false,
      generation_config: thinking && { thinking_level: thinking },
      response_format: { type: "text", mime_type: "application/json", schema: jsonSchema },
    }),
  };

  const stopAt = Date.now() + totalMs;
  let failure = { reason: "failed" as NoAnswer, detail: "not sent" };
  const pauses = model === everydayModel ? PAUSES_MS : PAUSES_MS.slice(0, 1);
  for (const pause of [0, ...pauses]) {
    if (pause > 0) {
      if (stopAt - Date.now() < pause + SHORTEST_MS) break;
      await new Promise((resolve) => setTimeout(resolve, pause));
    }
    countRequest(key, model);
    const result = await send(init, schema, stopAt - Date.now());
    if (result.tokens) countTokens(key, model, result.tokens);
    if (result.ok) return { ok: true, data: result.data };
    if (result.reason === "used-up") markUsedUp(key, model);
    console.warn(`gemini: ${result.detail}`);
    failure = { reason: result.reason, detail: `${model}: ${result.detail}` };
    if (!result.serverError) break;
  }
  return { ok: false, ...failure };
}
