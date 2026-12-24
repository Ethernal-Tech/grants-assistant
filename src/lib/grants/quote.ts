// Looks up what the AI quotes in the text it was given. A quote comes with the lines it stands under,
// because "natural persons" says little without "Who cannot apply?" above it.
import { decodeEntities } from "./text";

/** Under this many characters, a match says nothing. */
const SHORTEST = 10;

const superscripts = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const subscripts = "₀₁₂₃₄₅₆₇₈₉";

/**
 * One spelling for "^1" and "_2", as `htmlToText` writes them. Footnote numbers go, so a quote can
 * leave them out. After a small number the mark stays, because there it is an exponent: 10^6.
 */
function withoutFootnotes(text: string): string {
  return (
    text
      .replace(/(\d)\^(st|nd|rd|th)(?!\p{L})/giu, "$1$2")
      .replace(/(\p{L})_(?=\d)/gu, "$1")
      // Units and variables: m^2, km^3, x^2.
      .replace(/(?<!\p{L})(\p{L}|[kcdm]m)\^(?=\d)/giu, "$1")
      .replace(/ ?\^\[\d{1,3}\]/g, "")
      .replace(/([\p{L}.,;:!?)\]"'%€$£]|\d[ .,']?\d{3})\^(?:\(\d{1,2}\)|\d{1,2}|\*{1,3})(?!\d)/gu, "$1")
  );
}

/** Leaves out what differs between two copies of the same words. Capitals stay. */
function plain(text: string): string {
  const spelled = decodeEntities(text)
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (run) => `^${Array.from(run, (c) => superscripts.indexOf(c)).join("")}`)
    .replace(/[₀-₉]+/g, (run) => `_${Array.from(run, (c) => subscripts.indexOf(c)).join("")}`)
    .normalize("NFKC")
    .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, "")
    .replace(/["'`´‘’‚‛“”„‟«»‹›]/g, "'")
    .replace(/[‐‑‒–—―−]/g, "-")
    // The marks that `htmlToText` adds, which a quote may leave out.
    .replace(/^ *#{1,7} /gm, "")
    .replace(/\||•|(?<=^|\s)-(?=\s)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return withoutFootnotes(spelled);
}

/** Keeps the length, so that places in one are places in the other. */
const lower = (text: string) =>
  text.replace(/\p{Lu}/gu, (letter) => {
    const small = letter.toLowerCase();
    return small.length === letter.length ? small : letter;
  });

/** The level of a line that is all bold. */
const title = 7;

interface Block {
  kind: "section" | "heading" | "item" | "text";
  /** Of a heading 1 to 6, of a bold title 7, otherwise how far in the line stands. */
  level: number;
  text: string;
  /** Has the cells of a table row. */
  row: boolean;
}

function blocksOf(text: string): Block[] {
  const blocks: { kind: Block["kind"]; level: number; row: boolean; lines: string[] }[] = [];
  let afterTitle = false;
  for (const raw of text.split("\n")) {
    const line = plain(raw);
    if (!line) continue;
    const item = /^( *)[-•] /.exec(raw);
    const heading = /^(#{1,7}) /.exec(raw);
    const isTitle = heading?.[1]!.length === title;
    // A bold line right after a title, question or introduction may be what that line leads to.
    const last = blocks.at(-1);
    const afterLead =
      afterTitle || (last?.kind === "text" && /[?:]['")\]]*$/.test(last.lines.at(-1)!));
    afterTitle = isTitle;
    let kind: Block["kind"] = "text";
    if (/^=== .* ===$/.test(raw)) kind = "section";
    else if (heading && !(isTitle && afterLead)) kind = "heading";
    else if (item) kind = "item";

    // A line can also break in the middle of a sentence.
    const goesOn =
      kind === "text" &&
      (last?.kind === "text" || last?.kind === "item") &&
      /^\p{Ll}/u.test(line) &&
      !/[.!?:]['")\]]*$/.test(last.lines.at(-1)!);
    if (goesOn) last.lines.push(line);
    else {
      const level = kind === "heading" ? heading![1]!.length : /^ */.exec(raw)![0].length;
      blocks.push({ kind, level, row: raw.includes("|"), lines: [line] });
    }
  }
  return blocks.map(({ lines, ...block }) => ({ ...block, text: lines.join(" ") }));
}

const abbreviation =
  /(?:^|[^\p{L}])(?:\p{L}|etc|no|nr|art|incl|excl|max|min|approx|ca|cf|vs|mr|ms|dr|st)\.$/iu;

function sentencesOf(text: string): string[] {
  const sentences: string[] = [];
  let start = 0;
  for (const { index, 0: end } of text.matchAll(/(?:\?['")\]]*|[.!]['")\]]*(?= \P{Ll})) /gu)) {
    // Longer than any abbreviation, and short, because a line can have thousands of stops.
    if (abbreviation.test(text.slice(Math.max(0, index - 8), index + 1))) continue;
    sentences.push(text.slice(start, index + end.length));
    start = index + end.length;
  }
  if (start < text.length) sentences.push(text.slice(start));
  return sentences;
}

const negation =
  /(?<!\p{L})(?:no|not|none|never|only|unless|except|cannot|neither|nor|without|excluded|excluding|ineligible|non-eligible)(?!\p{L})|n't(?!\p{L})/iu;

interface Sentence {
  start: number;
  end: number;
  under: string[];
  /** Places in the whole text, or Infinity: where the first word starts and a negation ends. */
  words: number;
  negated: number;
}

/** From the outside in: headings have their level, 1 to 7, then these, then list items. */
const question = 8;
const introduction = 9;
const firstItem = 10;

/** Longer than this, a line without a stop is no title for what follows. */
const LONGEST_TITLE = 100;

function read(text: string) {
  const parts: string[] = [];
  const sentences: Sentence[] = [];
  let length = 0;
  /** What the next line stands under. Each entry gives way to one of the same or a lower rank. */
  let leads: { rank: number; text: string; guessed?: boolean }[] = [];
  const add = (rank: number, lead: string) => {
    leads = [...leads.filter((other) => other.rank < rank), { rank, text: lead }];
  };

  /** For a line that has no colon but may lead to the next: it only takes the place of another such. */
  const guess = (lead: string) => {
    const others = leads.filter(({ guessed }) => !guessed);
    const rank = Math.max(introduction, others.at(-1)?.rank ?? 0) + 0.1;
    leads = [...others, { rank, text: lead, guessed: true }];
  };

  const blocks = blocksOf(text);
  let guessedAt = -1;
  for (const [i, block] of blocks.entries()) {
    const itemRank = firstItem + block.level;
    if (block.kind === "section") leads = [];
    if (block.kind === "heading") leads = leads.filter(({ rank }) => rank < block.level);
    if (block.kind === "item") leads = leads.filter(({ rank }) => rank < itemRank);
    // Another line of an item stands under it. After a list, only items such as "Not eligible:" stay.
    if (block.kind === "text") {
      leads = leads.filter(({ rank, text }) => {
        if (rank < firstItem) return true;
        if (block.level > 0 && rank >= itemRank) return false;
        return /[?:]['")\]]*$/.test(text) || (block.level > 0 && text.length <= LONGEST_TITLE);
      });
    }
    const titleAbove = guessedAt === i - 1 ? leads.find(({ guessed }) => guessed)?.text : undefined;
    const inBlock = sentencesOf(block.text);
    for (const sentence of inBlock) {
      const at = (index: number) => (index < 0 ? Infinity : length + index);
      const negative = negation.exec(sentence);
      parts.push(sentence);
      sentences.push({
        start: length,
        end: length + sentence.length,
        under: leads.map((lead) => lead.text),
        words: at(sentence.search(/[\p{L}\p{N}]/u)),
        negated: at(negative ? negative.index + negative[0].length : -1),
      });
      length += sentence.length;
      const asks = /([?:])['")\]]*\s*$/.exec(sentence.slice(-8));
      if (!asks) continue;
      let rank = asks[1] === "?" ? question : introduction;
      if (block.kind === "item") rank = itemRank + 0.5;
      else if (block.level > 0) rank = itemRank - 0.5;
      // "Not eligible" and then "Applicants of these types:" are both needed.
      leads = leads.filter((other) => other.rank < rank - 0.25);
      if (titleAbove && !leads.some((lead) => lead.text === titleAbove)) add(rank - 0.25, titleAbove);
      add(rank, sentence.trim());
    }
    if (block.kind === "heading") add(block.level, block.text);
    if (block.kind === "item") add(itemRank, block.text);
    if (block.kind === "text" && !/[?:]['")\]]*$/.test(block.text)) {
      const short =
        !block.row && block.text.length <= LONGEST_TITLE && !/[.!;,]['")\]]*$/.test(block.text);
      if (short || blocks[i + 1]?.kind === "item") {
        guess(inBlock.at(-1)!.trim());
        guessedAt = i;
      }
    }
    parts.push(" ");
    length += 1;
  }

  const sentenceAt = new Int32Array(length);
  // With the space between two lines.
  for (const [i, { start, end }] of sentences.entries()) sentenceAt.fill(i, start, end + 1);
  return { whole: parts.join(""), sentences, sentenceAt };
}

/** Only a part of a word or number: "eligible" of "ineligible", "up to 60" of "up to 60 000". */
function isCut(before: string, wanted: string, after: string): boolean {
  return (
    /[\p{L}\p{N}^_]$|[\p{L}\p{N}]-$|\d[.,]$/u.test(before) ||
    /^[\p{L}\p{N}^_]|^-[\p{L}\p{N}]|^[.,]\d/u.test(after) ||
    (/^\d/.test(wanted) && /\d[\s.,'-]$/.test(before)) ||
    (/\d$/.test(wanted) &&
      /^[\s.,'-]\d|^ ?(?:[%/]|(?:million|billion|thousand|k)(?!\p{L}))/iu.test(after))
  );
}

/** Turns around, or limits, what stands before it. */
const turn = /^[\s,;(-]*(?:not|only|unless|except|provided)(?!\p{L})/iu;

export interface Passage {
  /** With "…" on a side where the text's sentence goes on. */
  quote: string;
  /** The heading, question, introduction and list items it stands under, from the outside in. */
  under: string[];
}

/**
 * Reads the text once and returns the function that looks a quote up. It gives null when the text
 * does not have the quote, or when the rest of the sentence could say the opposite.
 */
export function quoteFinder(text: string): (quote: string) => Passage | null {
  const { whole, sentences, sentenceAt } = read(text);
  const searched = lower(whole);

  return (quote) => {
    const wanted = lower(plain(quote)).replace(/^['\s.,;:-]+|['\s.,;:-]+$/g, "");
    if (wanted.length < SHORTEST) return null;
    for (let at = searched.indexOf(wanted); at >= 0; at = searched.indexOf(wanted, at + 1)) {
      const end = at + wanted.length;
      const first = sentences[sentenceAt[at]!]!;
      const last = sentences[sentenceAt[end - 1]!]!;
      if (first.negated <= at) continue;
      const before = whole.slice(Math.max(first.start, at - 2), at);
      const after = whole.slice(end, Math.min(last.end, end + 20));
      if (isCut(before, wanted, after)) continue;
      const goesOn = /[\p{L}\p{N}]/u.test(whole.slice(end, last.end));
      if (goesOn && turn.test(after)) continue;

      let shown = quote.replace(/^[\s.…]+|\s*(?:…|\.{3})\s*$/g, "").trim();
      if (first.words < at) shown = `… ${shown.replace(/^["'“”‘’\s,;:–—-]+/, "")}`;
      if (goesOn) shown = `${shown.replace(/["'“”‘’\s.,;:–—-]+$/, "")} …`;
      return { quote: shown, under: first.under };
    }
    return null;
  };
}
