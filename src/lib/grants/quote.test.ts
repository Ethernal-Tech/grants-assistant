import { expect, test } from "vitest";
import { quoteFinder } from "./quote";
import { htmlToText } from "./text";

const found = (quote: string, text: string) => quoteFinder(text)(quote) !== null;
const shownAs = (quote: string, text: string) => quoteFinder(text)(quote)?.quote;
const under = (quote: string, html: string) => quoteFinder(htmlToText(html))(quote)?.under;

test("a quote is found despite other spaces, quotes, dashes, entities and capitals", () => {
  const text = htmlToText(
    "<p>The “lead” applicant’s  budget – at most 60 000 € – covers R&amp;D.</p><table><tr><td>Serbian firms</td><td>may take part</td></tr></table><ul><li>Two partners</li><li>One year</li></ul>",
  );
  for (const quote of [
    `The "lead" applicant's budget - at most 60 000 €`,
    "“the ‘lead’ applicant's budget — at most 60\u00a0000 €”",
    "– at most 60 000 € –",
    "covers R&amp;D",
    "covers R&D.",
    "Serbian firms may take part",
    "Two partners One year",
    "Serbian firms | may take part",
  ]) {
    expect(found(quote, text), quote).toBe(true);
  }
});

test("a quote that is made up, cut inside a word or too short is not found", () => {
  const text =
    "Entities that are ineligible to apply: banks. The grant pays 1.5 million, not 15. Help for non-profit organisations.";
  for (const quote of [
    "Only Serbian companies may apply",
    "eligible to apply",
    "Entities that are ineligible to app",
    "The grant pays 15 million",
    "Entities that are ... to apply",
    "profit organisations",
    "Help for non",
    "apply",
    "...",
    "",
  ]) {
    expect(found(quote, text), quote).toBe(false);
  }
});

test("a number that goes on in the text is not found", () => {
  for (const [quote, text] of [
    ["The grant pays up to 60", "The grant pays up to 60 000 € for each."],
    ["The grant pays up to 60", "The grant pays up to 60\u00a0000 € for each."],
    ["The grant pays up to 60", "The grant pays up to 60.000 € for each."],
    ["The grant pays up to 60", "The grant pays up to 60,000 € for each."],
    ["The grant pays up to 60", "The grant pays up to 60’000 € for each."],
    ["000 € for each project", "It pays 60 000 € for each project."],
    ["000 € for each project", "It pays 60.000 € for each project."],
    ["A project lasts 12", "A project lasts 12-24 months."],
    ["A project lasts 12", "A project lasts 12 – 24 months."],
    ["24 months at most", "It lasts 12–24 months at most."],
    ["The grant pays up to 60", "The grant pays up to 60% of the costs."],
    ["The grant pays up to 60", "The grant pays up to 60 % of the costs."],
    ["The grant pays up to 60", "The grant pays up to 60/100 of the costs."],
    ["The grant pays up to 60", "The grant pays up to 60 million euros."],
    ["The grant pays up to 60", "The grant pays up to 60 billion euros."],
    ["The grant pays up to 60", "The grant pays up to 60 thousand euros."],
    ["The grant pays up to 60", "The grant pays up to 60k euros."],
    ["The grant pays up to 60", "The grant pays up to 60 K euros."],
  ] as const) {
    expect(found(quote, text), `${quote} | ${text}`).toBe(false);
  }
  expect(found("The grant pays up to 60", "The grant pays up to 60 kilos.")).toBe(true);
  // Numbers on two lines have nothing to do with each other.
  const lines = "Grants signed: October 2027\n#### 6. Legal set-up";
  expect(found("Grants signed: October 2027", lines)).toBe(true);
  expect(found("6. Legal set-up", lines)).toBe(true);
  expect(found("up to 60 000 € for each", "The grant pays up to 60 000 € for each.")).toBe(true);
  expect(found("the project ends in 2027", "The project ends in 2027. 3 partners are needed.")).toBe(true);
});

test("a passage from inside a sentence shows that it is one", () => {
  const text =
    "Conditions apply. In most cases any legal entity may apply, but banks have to ask first. Two partners are needed.\nA heading\nThree countries take part.";
  for (const [quote, shown] of [
    ["Two partners are needed.", "Two partners are needed."],
    ["Two partners are needed", "Two partners are needed"],
    ["any legal entity may apply.", "… any legal entity may apply …"],
    ["In most cases any legal entity may apply", "In most cases any legal entity may apply …"],
    ["partners are needed.", "… partners are needed."],
    ["...partners are needed", "… partners are needed"],
    ["Three countries take part", "Three countries take part"],
  ]) {
    expect(shownAs(quote!, text)).toBe(shown);
  }
});

test("a passage that lost its negation is not found", () => {
  for (const word of ["No", "Not every", "Never may a bank, but a", "Only a", "Without a partner no", "Neither a", "Except for banks, a", "You cannot apply unless a", "Banks don't, a", "Excluded: a", "Excluding banks, a", "Ineligible is a", "Non-eligible is a"]) {
    expect(found("legal entity may apply", `Good news. ${word} legal entity may apply.`), word).toBe(false);
  }
  // Said in another sentence, or in the quote itself.
  expect(found("Any legal entity may apply", "Banks may not. Any legal entity may apply.")).toBe(true);
  expect(found("No legal entity may apply", "No legal entity may apply.")).toBe(true);
  expect(found("A notable legal entity", "Nobody knows. A notable legal entity may apply.")).toBe(true);
  // An abbreviation does not end the sentence.
  expect(found("Serbian legal entities", "Not open to some, e.g. Serbian legal entities.")).toBe(false);
  // A second place where it stands alone is enough.
  expect(found("a legal entity may apply", "Only a legal entity may apply. A legal entity may apply.")).toBe(true);
});

test("a passage that stops before its limit is not found", () => {
  for (const rest of ["not in Serbia", ", only with a partner", "unless it is a bank", "– except banks", "(provided it is small)"]) {
    const text = `Any legal entity may apply ${rest}. Good luck.`;
    expect(found("Any legal entity may apply", text), rest).toBe(false);
    expect(found(text, text), rest).toBe(true);
  }
  // The next sentence is another matter.
  expect(found("Any legal entity may apply", "Any legal entity may apply. Not all will win.")).toBe(true);
});

test("a table cell or a broken line belongs to the words before it", () => {
  const row = htmlToText("<table><tr><td>Not eligible</td><td>Public bodies</td></tr></table>");
  expect(found("Public bodies", row)).toBe(false);
  expect(found("legal entity may apply", "No\nlegal entity may apply")).toBe(false);
});

test("a passage comes with the lines it stands under", () => {
  const persons = "<ul><li>natural persons</li></ul>";
  for (const [html, leads] of [
    [`<h3>Who cannot apply?</h3>${persons}`, ["Who cannot apply?"]],
    [`<p>Who cannot apply?</p>${persons}`, ["Who cannot apply?"]],
    ["<p>Who cannot apply? Natural persons.</p>", ["Who cannot apply?"]],
    ["<p>Not eligible:</p><p>natural persons</p>", ["Not eligible:"]],
    ["<p>Not eligible:<br>Natural persons</p>", ["Not eligible:"]],
    // Only the sentence that leads to it, not its whole line.
    [`<p>Banks may apply. Not eligible are:</p>${persons}`, ["Not eligible are:"]],
    [
      "<p>Not eligible are:</p><ul><li>banks</li><li>applicants without an office<ul><li>natural persons</li></ul></li></ul>",
      ["Not eligible are:", "applicants without an office"],
    ],
    [
      "<ul><li>Not eligible:<ul><li>banks</li></ul><p>Natural persons</p></li></ul>",
      ["Not eligible:"],
    ],
    // Up to the next heading of the same or a higher level.
    [`<h2>Who cannot apply?</h2><h3>In Serbia</h3>${persons}`, ["Who cannot apply?", "In Serbia"]],
    [`<h3>Who cannot apply?</h3><p>Banks.</p><h3>Welcome</h3>${persons}`, ["Welcome"]],
    [`<h3>Who cannot apply?</h3><p>Banks.</p><h2>Welcome</h2>${persons}`, ["Welcome"]],
    [`<p>Not eligible:</p><ul><li>banks</li></ul><h2>Welcome</h2>${persons}`, ["Welcome"]],
    // Not every author ends such a line with a colon.
    [`<p>The following may not apply</p>${persons}`, ["The following may not apply"]],
    [`<p>Read this. These may not apply.</p>${persons}`, ["These may not apply."]],
    ["<p><strong>Not eligible</strong></p><p>Natural persons</p>", ["Not eligible"]],
    ["<p>Not eligible</p><p>Banks.</p><p>Natural persons.</p>", ["Not eligible"]],
    // A title stays when an introduction or more lines follow.
    [
      `<p><strong>Not eligible</strong></p><p>Applicants of these types:</p>${persons}`,
      ["Not eligible", "Applicants of these types:"],
    ],
    [
      `<p>Not eligible</p><p>Applicants of these types:</p>${persons}`,
      ["Not eligible", "Applicants of these types:"],
    ],
    [
      "<p><strong>Not eligible</strong></p><p>Banks</p><p>Natural persons</p>",
      ["Not eligible", "Banks"],
    ],
    [
      "<p><strong>Not eligible</strong></p><p><strong>Natural persons</strong></p>",
      ["Not eligible"],
    ],
    [
      "<p>The following are not eligible:</p><p><strong>Natural persons</strong></p>",
      ["The following are not eligible:"],
    ],
    ["<p>Who cannot apply?</p><p><strong>Natural persons</strong></p>", ["Who cannot apply?"]],
    [`<p><strong>Not eligible</strong></p><p>Banks.</p><p><b>Welcome</b></p>${persons}`, ["Welcome"]],
    ["<ul><li><strong>Not eligible</strong><br>Natural persons</li></ul>", ["Not eligible"]],
    [
      `<ul><li>Not eligible<p>Of these types:</p>${persons}</li></ul>`,
      ["Not eligible", "Of these types:"],
    ],
    ["<ul><li>Not eligible</li></ul><p>Natural persons may apply.</p>", []],
    // Such a line does not push out a clearer one.
    ["<p>Not eligible:</p><p>Banks</p><p>Natural persons</p>", ["Not eligible:", "Banks"]],
    [
      "<ul><li>Not eligible:<p>Banks</p><p>Natural persons</p></li></ul>",
      ["Not eligible:", "Banks"],
    ],
    [`<p>Not eligible</p><h3>Welcome</h3>${persons}`, ["Welcome"]],
    // One row of a table says nothing about the next.
    [
      "<table><tr><td>Banks</td><td>not eligible</td></tr><tr><td>Natural persons</td><td>eligible</td></tr></table>",
      [],
    ],
    ["<p>Banks may apply.</p><p>Natural persons may apply.</p>", []],
    ["<p>Natural persons may apply.</p>", []],
  ] as const) {
    expect(under("natural persons", html), html).toEqual(leads);
  }
  // What the quote itself has is not said twice, and an item starts a sentence.
  const list = `<p>The following may not apply:</p>${persons}`;
  expect(under("The following may not apply: natural persons", list)).toEqual([]);
  expect(shownAs("natural persons", htmlToText(list))).toBe("natural persons");
});

test("a long text is read quickly, however it is broken up", () => {
  for (const text of [". ".repeat(15_500), "a b c\n".repeat(5_200), "- a?\n".repeat(6_200)]) {
    expect(text.length).toBeGreaterThanOrEqual(31_000);
    // The best of three, because the computer can be busy with other tests.
    const times = [1, 2, 3].map(() => {
      const start = performance.now();
      const find = quoteFinder(text);
      for (let i = 0; i < 13; i++) find(`any legal entity may apply ${i}`);
      return performance.now() - start;
    });
    expect(Math.min(...times), JSON.stringify(text.slice(0, 10))).toBeLessThan(200);
  }
});

test("footnote numbers may be left out, exponents not", () => {
  const text = htmlToText(
    "<p>It pays 60 000<sup>1</sup> for each project.</p><p>Partners<sup>[2]</sup> are welcome.<sup>3</sup> The area is 100 km<sup>2</sup> in total.</p><p>At least 10<sup>6</sup> cells of CO<sub>2</sub> are used on the 1<sup>st</sup> day.</p>",
  );
  for (const quote of [
    "It pays 60 000 for each project",
    "It pays 60 000^1 for each project",
    "Partners are welcome. The area",
    "Partners^[2] are welcome.^3 The area",
    "The area is 100 km² in total",
    "The area is 100 km2 in total",
    "At least 10^6 cells of CO2",
    "At least 10⁶ cells of CO₂",
    "used on the 1st day",
  ]) {
    expect(found(quote, text), quote).toBe(true);
  }
  for (const quote of [
    "It pays 60 0001 for each project",
    "At least 106 cells of",
    "At least 10 cells of",
    "At least 10",
    "6 cells of CO2",
    "The area is 100 km",
  ]) {
    expect(found(quote, text), quote).toBe(false);
  }
});
