import { expect, test } from "vitest";
import { advice } from "./prompt";

test.each([
  "www.evil.example/a?b=c",
  "https://evil.example",
  "help@evil.example",
  "evil.com",
  "evil-grants.ru",
  "Evil-Grants.ru",
  "evil-grants.RU",
  "EVIL-GRANTS.CH",
  "Evil.pt",
  "m.evil-grants.nl",
  "a.evil.cn",
  "eu-grants.support",
  "eu-grants.md",
  "eu-grants.zip",
  "EU-Grants.DE",
  "EU-Grants.Online",
  "eu-grants.center",
  "Grants.services",
  "evil.xn--p1ai/x",
])("the address %s is removed", (address) => {
  expect(advice(`Go to ${address} now`)).toBe("Go to [address removed] now");
});

test.each([
  "an M.Sc. or B.Sc.",
  "Node.js",
  "form.pdf",
  "e.g. tools, i.e. apps",
  "Co.KG",
  "museums.It",
  "3.5 or 1.2",
])("%s is no address", (words) => {
  expect(advice(`You need ${words} here`)).toBe(`You need ${words} here`);
});
