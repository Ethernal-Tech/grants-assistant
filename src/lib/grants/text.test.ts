import { expect, test } from "vitest";
import { cleanHtml } from "../portal/html";
import { sampleGrants } from "./samples";
import { grantText, htmlToText } from "./text";

test("HTML becomes lines, with list items marked", () => {
  const html =
    "<h1>Who <b>can</b> apply</h1><p>Small\n companies<br />and others</p><ul><li>One</li><li><p>Two</p></li></ul>";
  expect(htmlToText(html)).toBe("# Who can apply\nSmall companies\nand others\n- One\n- Two");
});

test("headings and nested lists keep their level", () => {
  const html =
    "<h3>Who<br>can apply</h3><ol><li>Not these:<ul><li> </li><li><p>banks</p><p>of any size</p></li></ul>but</li><li>all</li></ol><h2> </h2><p>End</p>";
  expect(htmlToText(html)).toBe(
    "### Who can apply\n- Not these:\n  - banks\n    of any size\n  but\n- all\nEnd",
  );
  expect(htmlToText("<table><tr><td><h3>Who</h3></td><td>All</td></tr></table>")).toBe("Who | All");
});

test("a line that is all bold is a title, below every heading", () => {
  for (const [html, text] of [
    ["<p><strong>Who may </strong><b>apply</b></p><p>Banks.</p>", "####### Who may apply\nBanks."],
    ["<p><strong>Not eligible</strong>:</p>", "####### Not eligible:"],
    ["<p>* * *</p>", "* * *"],
    ["<p>Banks may apply<br><strong>only as partners</strong></p>", "Banks may apply\nonly as partners"],
    ["<p><strong>Banks</strong> may apply</p>", "Banks may apply"],
    ["<p><strong>Banks may not apply.</strong></p>", "Banks may not apply."],
    [`<p><strong>${"long ".repeat(40)}</strong></p>`, "long ".repeat(40).trim()],
    ["<h2><strong>Banks</strong></h2>", "## Banks"],
    ["<table><tr><td><strong>Banks</strong></td></tr></table>", "Banks"],
    ["<ul><li><strong>Banks</strong></li></ul>", "- Banks"],
  ] as const) {
    expect(htmlToText(html), html).toBe(text);
  }
});

test("lines of a list item stand under it, and deep lists do not grow without end", () => {
  expect(htmlToText("<ul><li>One<p>More</p><ul><li>Two<br>Yet more</li></ul></li></ul><p>End</p>")).toBe(
    "- One\n  More\n  - Two\n    Yet more\nEnd"
  );
  const deep = `${"<ul><li>a".repeat(5_000)}${"</li></ul>".repeat(5_000)}`;
  expect(htmlToText(deep).length).toBeLessThan(150_000);
});

test("table cells are separated and rows keep to a line", () => {
  const html = `<table>  <tbody> <tr> <th>Country</th> <th>Share</th> </tr>
    <tr><td><p>Serbia</p></td><td><p>70%</p><ul><li>staff</li><li>travel</li></ul></td></tr></tbody></table><p>After</p>`;
  expect(htmlToText(html)).toBe("Country | Share\nSerbia | 70% - staff - travel\nAfter");
  const nested = "<table><tr><td>a<table><tr><td>b</td><td>c</td></tr></table></td><td>d</td></tr></table>";
  expect(htmlToText(nested)).toBe("a b | c | d");
});

test("raised and lowered text does not merge into numbers and words", () => {
  const html =
    '<p>60 000<sup>1</sup> or 10<sup>6</sup>, CO<sub>2</sub>, note<sup> <a href="https://a.example">[2]</a></sup>.</p><p>[1] <sup> </sup>End<sup></sup> 5</p>';
  expect(htmlToText(html)).toBe("60 000^1 or 10^6, CO_2, note ^[2].\n[1] End 5");
});

test("entities are decoded once", () => {
  expect(htmlToText(cleanHtml("<p>R&amp;D &lt;b&gt; 5&nbsp;&euro; &#8211; &amp;lt;</p>"))).toBe(
    "R&D <b> 5 € – &lt;",
  );
  expect(htmlToText("<p>&#x41;&#9999999999;&unknown;</p>")).toBe("A&#9999999999;&unknown;");
});

test("a grant without any text has none, whatever its title", () => {
  const grant = sampleGrants(new Date())[0]!;
  const text = grantText(grant)!;
  for (const part of [
    `=== Title ===\n${grant.title}`,
    "=== Description ===\n",
    "Sample description",
    "=== Conditions ===\n",
    "any legal entity may apply",
  ]) {
    expect(text).toContain(part);
  }
  expect(grantText({ ...grant, descriptionHtml: "", conditionsHtml: "<p> </p><br />" })).toBeNull();
});
