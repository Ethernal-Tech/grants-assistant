// Counts visits at GoatCounter, without its script: visitors type a key here, so only our own code
// runs on the page. What was typed, searched or opened is never sent.

/** Such as "https://name.goatcounter.com/count". Nothing is counted without one. */
const counter = process.env.NEXT_PUBLIC_COUNTER ?? "";
export const isCounted = counter !== "";

const pages = ["/", "/match", "/idea", "/grant", "/privacy"];

/** Only which page it is: whatever else stands in an address stays here. */
export function pageName(path: string): string {
  const name = path.replace(/(.)\/$/, "$1");
  return pages.includes(name) ? name : "/404";
}

/** The site that a visitor came from, without the page there. Null when it is this one, or not known. */
export function siteOf(referrer: string, own: string): string | null {
  if (!URL.canParse(referrer)) return null;
  const { protocol, host } = new URL(referrer);
  return host && host !== own ? `${protocol}//${host}` : null;
}

/** A page that was opened in the background, or ahead of time, may never be looked at. */
const seen = () =>
  new Promise<void>((resolve) => {
    if (document.visibilityState === "visible") resolve();
    else document.addEventListener("visibilitychange", () => resolve(), { once: true });
  });

async function send(values: Record<string, string>): Promise<void> {
  const { webdriver, globalPrivacyControl } = navigator as Navigator & { globalPrivacyControl?: boolean };
  // Not for our own tests, and not for visitors whose browser says no.
  if (!isCounted || webdriver || globalPrivacyControl) return;
  await seen();
  const random = Math.random().toString(36).slice(2, 7);
  await fetch(`${counter}?${new URLSearchParams({ ...values, rnd: random })}`, {
    method: "POST",
    mode: "no-cors",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    // Also when the visitor leaves at once.
    keepalive: true,
  }).catch(() => {
    // Some browsers block every counter. The page works without.
  });
}

let first = true;
export function countPage(path: string): void {
  const from = first ? siteOf(document.referrer, location.host) : null;
  first = false;
  void send({ p: pageName(path), ...(from && { r: from }) });
}

export type Question = "match" | "ideas" | "check" | "summary";
export const countQuestion = (question: Question): void => void send({ p: `AI: ${question}`, e: "true" });
