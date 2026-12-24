import { expect, test } from "vitest";
import { sampleGrants } from "../grants/samples";
import type { Grant } from "../grants/types";
import { withoutRepeats } from "./repeats";

const [sample] = sampleGrants(new Date());
const call = (title: string, date = "2027-01-13"): Grant => ({ ...sample!, title, deadlines: [date] });
const left = (calls: Grant[], onPortal: Grant[]) =>
  withoutRepeats(calls, onPortal).map((grant) => grant.title);

test.each([
  ["FactoryX 2026-2027 Open Call", "FACTORYX"],
  ["EIT Higher Education Initiative: Call for Proposals 2026", "Call for Proposals 2026"],
  ["Women in Agrifood Programme 2027–2028", "Women in Agrifood Programme 2027-2028"],
  ["Proof of Concept and Validation", "Proof of Concept & Validation Call"],
])("%s is the portal's %s", (ours, theirs) => {
  expect(left([call(ours)], [call(theirs)])).toEqual([]);
});

test("another deadline or another word makes another call", () => {
  expect(left([call("FactoryX")], [call("FactoryX", "2027-06-01")])).toEqual(["FactoryX"]);
  expect(left([call("Validation Call Health")], [call("Validation Call Food")])).toHaveLength(1);
});

test("one of several deadlines is enough", () => {
  const twoDates = { ...call("Seedbed"), deadlines: ["2026-12-16", "2027-01-13"] };
  expect(left([call("Seedbed Call for Startups")], [twoDates])).toEqual([]);
});

test("a call that EIT lists twice stays once, and a title without words hides nothing", () => {
  expect(left([call("Seedbed Call"), call("Seedbed call"), call("Rocket Up")], [call("…")])).toEqual([
    "Seedbed Call",
    "Rocket Up",
  ]);
});

test("a call is not hidden when it is unclear which one the portal has", () => {
  const both = ["Validation Call", "Validation Call Health"];
  expect(left(both.map((title) => call(title)), [])).toEqual(both);
  // The exact name decides.
  expect(left(both.map((title) => call(title)), [call("Validation Call")])).toEqual([both[1]]);

  const proposals = ["Food Call for Proposals 2026", "Health Call for Proposals 2026"];
  expect(left(proposals.map((title) => call(title)), [call("Call for Proposals 2026")])).toEqual(proposals);
});
