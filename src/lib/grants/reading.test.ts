import { expect, test } from "vitest";
import { forReading } from "./reading";

test("links without words go, and nothing else changes", () => {
  const link = '<a href="https://example.eu/">the <b>guide</b></a>';
  const around = (inside: string) => `<a href="https://example.eu/">${inside}</a>`;
  expect(forReading(`<p>See ${link}${around("")}.</p>`)).toBe(`<p>See ${link}.</p>`);
  expect(forReading("<p>Horiz<a></a>on</p>")).toBe("<p>Horizon</p>");
  for (const inside of ["<br />", "<sup></sup>", " \u00a0<b>&nbsp;</b>"]) {
    expect(forReading(`<p>One${around(inside)}two</p>`)).toBe(`<p>One${inside}two</p>`);
  }
});

test("headings start below those of the page", () => {
  expect(forReading("<h1>A</h1><h2>B</h2><table></table>")).toBe(
    '<h3>A</h3><h4>B</h4><table tabindex="0" role="table"></table>',
  );
});
