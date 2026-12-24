import { expect, test } from "vitest";
import hostile from "./fixtures/hostile.json";
import { cleanHtml } from "./html";

test("removes hostile html", () => {
  const clean = cleanHtml(hostile.html);

  expect(clean).not.toMatch(/script|onclick|onerror|iframe|<img|style=|alert|steal|evil|relative|https:\/grants|http:login/i);
  expect(clean).toContain("<h3>Who can apply</h3>");
  expect(clean).toContain("<p>Small <strong>companies</strong></p>");
  expect(clean).toContain("Read the rules");
  expect(clean).toContain('href="https://ec.europa.eu/rules.pdf"');
  expect(clean).toContain('href="mailto:help@example.org"');
  expect(clean).toContain('rel="noopener noreferrer"');
  expect(clean).toContain("<li>One</li>");
  expect(clean).toContain('<td colspan="2">Cell</td>');
});
