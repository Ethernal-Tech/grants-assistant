"use client";

import { Blank } from "@/components/blank";
import type { GrantSummary } from "@/lib/data";
import {
  areaFilters,
  areaGroups,
  areaLabels,
  isInArea,
  otherAreas,
  type AreaFilter,
  type AreaGroup,
} from "@/lib/grants/areas";
import { kindLabels } from "@/lib/grants/format";
import { otherProgramme, parseQuery } from "@/lib/grants/params";
import { programmeName } from "@/lib/grants/programmes";
import { monthName } from "@/lib/grants/timeline";
import type { GrantQuery } from "@/lib/grants/types";
import { SearchInput } from "./search-input";

/** The form hears the change. */
const heard = () => {};

/** One sentence that says what the list shows. Every change shows at once, also in the address. */
export function Filters({
  query,
  live,
  months,
  onChange,
}: {
  query: GrantQuery;
  live: GrantSummary[];
  /** With a deadline in them. */
  months: { name: string; count: number }[];
  /** `typing` changes the address without a step for the back button. */
  onChange: (query: GrantQuery, typing: boolean) => void;
}) {
  // A shared link can name a programme that has no current grants; it stays selectable.
  const ids = new Set(live.flatMap(({ programmeId }) => programmeId ?? []));
  if (query.programmeId) ids.add(query.programmeId);
  const programmes = [...ids]
    .map((id) => ({ id, name: programmeName(id) }))
    .filter(({ name }) => name !== programmeName(null))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
  const counts = new Map(
    areaFilters.map((area) => [area, live.filter((grant) => isInArea(grant.areas, area)).length]),
  );
  const option = (area: AreaFilter, label: string) => (
    <option key={area} value={area}>{`${label} (${counts.get(area)})`}</option>
  );

  // The same for a month: it can be over.
  const { month } = query;
  const known = !month || months.some(({ name }) => name === month);
  const choices = known ? months : [{ name: month, count: 0 }, ...months];

  return (
    <form
      aria-label="Find grants"
      onSubmit={(event) => event.preventDefault()}
      onChange={(event) => {
        // The search field tells by itself.
        if (!(event.target instanceof HTMLSelectElement)) return;
        const fields = [...new FormData(event.currentTarget)].map(([name, value]) => [name, `${value}`]);
        const { text } = query;
        onChange({ ...parseQuery(new URLSearchParams(fields)), text }, false);
      }}
      className="sentence max-w-[34ch]"
    >
      Show grants about{" "}
      <SearchInput
        id="text"
        label="Search"
        text={query.text}
        placeholder="anything"
        onType={(text) =>
          onChange({ ...query, text: parseQuery(new URLSearchParams({ text })).text }, true)
        }
        className="blank w-[7em] bg-transparent outline-none placeholder:text-muted focus-visible:border-ink"
      />{" "}
      in{" "}
      <Blank name="area" label="Area" value={query.area === "all" ? "" : (query.area ?? "")} onChange={heard}>
        <option value="">all areas</option>
        {option("open", areaLabels.open)}
        {(Object.keys(areaGroups) as AreaGroup[]).map((key) => (
          <optgroup key={key} label={areaGroups[key].label}>
            {option(key, areaGroups[key].all)}
            {areaGroups[key].areas.map((area) => option(area, areaLabels[area]))}
          </optgroup>
        ))}
        {option(otherAreas, "Other")}
      </Blank>
      , closing{" "}
      <Blank name="month" label="Closes" value={query.month ?? ""} onChange={heard}>
        <option value="">any time</option>
        {choices.map(({ name, count }) => (
          <option key={name} value={name}>{`${monthName(name)} (${count})`}</option>
        ))}
      </Blank>
      , from{" "}
      <Blank
        name="programme"
        label="Programme"
        value={query.programmeNotIn ? otherProgramme : (query.programmeId ?? "")}
        onChange={heard}
      >
        <option value="">any programme</option>
        {programmes.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
        <option value={otherProgramme}>{programmeName(null)}</option>
      </Blank>{" "}
      and of{" "}
      <Blank name="kind" label="Type" value={query.kind ?? ""} onChange={heard}>
        <option value="">any type</option>
        {Object.entries(kindLabels).map(([kind, label]) => (
          <option key={kind} value={kind}>
            {label}
          </option>
        ))}
      </Blank>
      ,{" "}
      <Blank name="status" label="Status" value={query.status ?? ""} onChange={heard}>
        <option value="">open or opening soon</option>
        <option value="open">open now</option>
        <option value="forthcoming">not yet open</option>
      </Blank>
      , with the{" "}
      <Blank name="sort" label="Sort by" value={query.sort ?? ""} onChange={heard}>
        <option value="">soonest deadlines</option>
        <option value="budget">largest budgets</option>
        <option value="newest">newest ones</option>
      </Blank>{" "}
      first.
    </form>
  );
}
