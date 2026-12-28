// GitHub Pages sends no headers of ours, so the security policy goes into each page. Of the scripts
// that stand in a page, only those that the build wrote may run, by their hashes.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const out = path.join(import.meta.dirname, "../out");
// Where the visits are counted, if they are.
const counter = process.env.NEXT_PUBLIC_COUNTER ? ` ${process.env.NEXT_PUBLIC_COUNTER}` : "";
const files = (await readdir(out, { recursive: true })).filter((file) => file.endsWith(".html"));

for (const name of files) {
  const file = path.join(out, name);
  const html = await readFile(file, "utf8");
  const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]
    .filter(([, attributes]) => !/\ssrc=/.test(attributes))
    .map(([, , text]) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`);
  const policy = [
    "default-src 'self'",
    `script-src 'self' ${[...new Set(inline)].join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    `connect-src 'self' https://generativelanguage.googleapis.com${counter}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
  const start = '<head><meta charSet="utf-8"/>';
  // Without its policy, no page may be published.
  if (!html.includes(start)) throw new Error(`${name} has no place for the policy`);
  const tag = `<meta http-equiv="Content-Security-Policy" content="${policy}"/>`;
  await writeFile(file, html.replace(start, () => start + tag));
}
console.log(`The policy is in ${files.length} pages`);
