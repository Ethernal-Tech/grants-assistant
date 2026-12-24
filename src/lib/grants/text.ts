// The words of a grant without its HTML: what the AI reads, and what its quotes are looked up in.
import type { Grant } from "./types";

const named: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (whole, hex, decimal, name) => {
    if (name) return named[name.toLowerCase()] ?? whole;
    const code = hex ? parseInt(hex, 16) : Number(decimal);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

/** A longer bold line, or one with a small first letter or a stop at its end, is emphasis, no title. */
const LONGEST_TITLE = 100;
/** Without a limit, a few thousand nested lists would become megabytes of spaces. */
const DEEPEST_LIST = 10;

const breaks = /^(?:h[1-6]|p|br|div|ul|ol|li|table|caption|tr)$/;

/**
 * Already sanitised HTML as lines. Headings start with "#", list items with "-", further in when a
 * list stands in another, and the other lines of an item stand in as far as its words. A line that
 * is all bold is a title: "#######", one below the smallest heading. A table row is one line, with
 * its cells separated by "|". Raised and lowered text gets a "^" or "_", or a footnote would become
 * a part of the number before it.
 */
export function htmlToText(html: string): string {
  const lines: string[] = [];
  let line = "";
  /** Waits for the first line with words: "## " or "- ". */
  let prefix = "";
  let insideHeading = false;
  let insideCells = 0;
  let lists = 0;
  /** Cells so far in each open row; tables can hold tables. */
  const rows: number[] = [];
  /** Waits for the first word, because many of these tags are empty. */
  let mark = "";
  let bold = 0;
  /** Whether the line has words that are not bold. */
  let hasPlainWords = false;

  const endLine = () => {
    const words = line.replace(/\s+/g, " ").trim();
    const isBold = !hasPlainWords && /[\p{L}\p{N}]/u.test(words);
    const isTitle = isBold && words.length <= LONGEST_TITLE && !/^\p{Ll}|[.!;,]$/u.test(words);
    line = "";
    hasPlainWords = false;
    if (!words) return;
    if (!prefix && lists > 0) prefix = "  ".repeat(Math.min(lists, DEEPEST_LIST));
    else if (!prefix && isTitle && rows.length === 0) prefix = "####### ";
    lines.push(prefix + words);
    prefix = "";
  };

  for (const [token, slash, tag] of html.matchAll(/<(\/?)([a-z][a-z0-9]*)[^>]*>|[^<]+|</gi)) {
    if (!tag) {
      const words = decodeEntities(token);
      if (bold === 0 && /[\p{L}\p{N}]/u.test(words)) hasPlainWords = true;
      if (mark && words.trim()) {
        line += mark + words.trimStart();
        mark = "";
      } else {
        line += words;
      }
      continue;
    }
    const name = tag.toLowerCase();
    if (name === "sup" || name === "sub") {
      mark = slash ? "" : name === "sup" ? "^" : "_";
      continue;
    }
    if (name === "strong" || name === "b") {
      bold = Math.max(0, bold + (slash ? -1 : 1));
      continue;
    }
    if (name === "td" || name === "th") {
      if (!slash && rows.length > 0 && rows[rows.length - 1]!++ > 0) line += " | ";
      insideCells = Math.max(0, insideCells + (slash ? -1 : 1));
      continue;
    }
    if (!breaks.test(name)) continue;

    const isHeading = /^h[1-6]$/.test(name);
    if (insideCells > 0 || (insideHeading && !isHeading)) {
      line += name === "li" && !slash ? " - " : " ";
    } else {
      endLine();
    }
    // Only now, because the line that just ended stood inside.
    if (name === "tr") {
      if (slash) rows.pop();
      else rows.push(0);
    }
    if (name === "ul" || name === "ol") lists = Math.max(0, lists + (slash ? -1 : 1));
    if (insideCells > 0 || (insideHeading && !isHeading)) continue;
    if (isHeading) {
      insideHeading = !slash;
      prefix = slash ? "" : `${"#".repeat(Number(name[1]))} `;
    }
    if (name === "li") prefix = slash ? "" : `${"  ".repeat(Math.min(Math.max(0, lists - 1), DEEPEST_LIST))}- `;
  }
  endLine();
  return lines.join("\n");
}

/** Everything the portal says about a grant in words, or null when that is only its title. */
export function grantText(grant: Grant): string | null {
  const description = htmlToText(grant.descriptionHtml);
  const conditions = htmlToText(grant.conditionsHtml);
  if (!description && !conditions) return null;
  return [
    `=== Title ===\n${grant.title}`,
    description && `=== Description ===\n${description}`,
    conditions && `=== Conditions ===\n${conditions}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}
