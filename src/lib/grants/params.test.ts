import { expect, test } from "vitest";
import { knownProgrammeIds } from "./programmes";
import { listHref, parseQuery as parse } from "./params";

const parseQuery = (params: Record<string, string>) => parse(new URLSearchParams(params));

test("bad parameters are ignored", () => {
  expect(parseQuery({})).toEqual({});
  expect(
    parseQuery({
      page: "-1",
      kind: "x",
      area: "gardening",
      month: "abc",
      status: "closed",
      sort: "title",
      programme: "99999999",
      text: "   ",
    }),
  ).toEqual({});
  for (const page of ["0", "1.5", "1e3", " 2", "99999999999999999999"]) {
    expect(parseQuery({ page }), page).toEqual({});
  }
  for (const month of ["2027-13", "2027-00", "2027-1", "2027-02-01", "02/2027", ""]) {
    expect(parseQuery({ month }), month).toEqual({});
  }
  expect(parseQuery({ text: "x".repeat(5000) }).text).toHaveLength(200);
  // The search has nothing to match in these, so they must not look like a filter.
  for (const text of ["***", "€", '" - "']) expect(parseQuery({ text }), text).toEqual({});
});

test("good parameters are kept", () => {
  expect(
    parseQuery({
      text: " solar storage ",
      programme: "43108390",
      kind: "cascade",
      area: "deep-tech",
      status: "forthcoming",
      month: "2028-02",
      sort: "newest",
      page: "3",
    }),
  ).toEqual({
    text: "solar storage",
    programmeId: "43108390",
    kind: "cascade",
    area: "deep-tech",
    status: "forthcoming",
    month: "2028-02",
    sort: "newest",
    page: 3,
  });
  for (const month of ["later", "none"]) expect(parseQuery({ month })).toEqual({ month });
  expect(parseQuery({ programme: "other" })).toEqual({ programmeNotIn: knownProgrammeIds });
});

test("page links keep the filters", () => {
  expect(listHref({}, 1)).toBe("/");
  expect(listHref({ text: "a&b", kind: "topic", page: 4 }, 2)).toBe(
    "/?text=a%26b&kind=topic&page=2",
  );
  expect(listHref({ programmeNotIn: knownProgrammeIds, sort: "budget" }, 1)).toBe(
    "/?programme=other&sort=budget",
  );
});

test("links keep the area", () => {
  expect(listHref({ area: "ai" }, 2)).toBe("/?area=ai&page=2");
  expect(listHref(parseQuery({ area: "all" }), 1)).toBe("/?area=all");
  expect(listHref({ area: "other" }, 1, "topic-x")).toBe("/?area=other&grant=topic-x");
});
