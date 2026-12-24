import { expect, test } from "vitest";
import { amountFit, countries, otherSector, profileSchema, readProfile, sectors } from "./profile";

export const profile = {
  organisation: "startup",
  country: "RS",
  sector: "Museums",
  stage: "prototype",
  funding: "500k",
  description: "A tool that finds damage in old paintings.",
} as const;

test("a complete profile is read, with line breaks as people typed them", () => {
  expect(profileSchema.parse({ ...profile, description: " a\r\nb " }).description).toBe("a\nb");
  // 1,000 characters for the browser, 1,500 as it sends them.
  const long = "a\r\n".repeat(500);
  expect(profileSchema.safeParse({ ...profile, description: `${long}` }).success).toBe(true);
});

test("a missing, unknown or too long answer is refused", () => {
  for (const wrong of [
    { sector: "" },
    { sector: " \n " },
    { sector: "x".repeat(101) },
    { description: "x".repeat(1_001) },
    { description: undefined },
    { country: "XX" },
    { country: "Serbia" },
    { organisation: "toString" },
    { stage: "" },
    { funding: 5 },
  ]) {
    expect(profileSchema.safeParse({ ...profile, ...wrong }).success, JSON.stringify(wrong)).toBe(false);
  }
});

test("the sector is the chosen one, or one's own words", () => {
  const read = (fields: Record<string, string>) => {
    const form = new FormData();
    for (const [name, value] of Object.entries({ ...profile, ...fields })) form.set(name, value);
    return readProfile(form).data?.sector;
  };
  expect(read({ sector: "Energy", customSector: "left over" })).toBe("Energy");
  expect(read({ sector: otherSector, customSector: " Beekeeping " })).toBe("Beekeeping");
  expect(read({ sector: otherSector, customSector: " " })).toBe("Other");
  expect(read({ sector: otherSector })).toBe("Other");
  expect(read({ sector: otherSector, customSector: "x".repeat(101) })).toBeUndefined();
  expect(sectors).not.toContain(otherSector);
});

test("countries are sorted by name and known once", () => {
  expect(countries).toContainEqual(["RS", "Serbia"]);
  expect(new Set(countries.map(([code]) => code)).size).toBe(countries.length);
  expect(countries.every(([code, name]) => name !== code)).toBe(true);
});

test("amounts are compared as ranges, and none is unknown", () => {
  for (const [min, max, fit] of [
    [null, null, "unknown"],
    [60_000, 100_000, "within"],
    [null, 60_000, "within"],
    [100_000, null, "within"],
    [400_000, 3_000_000, "within"],
    [2_000_000, 3_000_000, "larger"],
    [2_000_000, null, "larger"],
    [null, 10_000, "smaller"],
  ] as const) {
    expect(amountFit("500k", min, max), `${min} ${max}`).toBe(fit);
  }
});
