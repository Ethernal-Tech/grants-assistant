"use client";

import { useEffect, useRef } from "react";
import { Blank } from "@/components/blank";
import { maxSector, otherSector, sectors } from "@/lib/match/profile";

/**
 * A list to choose from, or one's own words. Styles alone show the second field; the script only
 * adds that the browser asks for it when it is needed.
 */
export function SectorField({ value }: { value: string | undefined }) {
  const custom = useRef<HTMLInputElement>(null);
  const listed = value === undefined || sectors.includes(value);

  const update = () => {
    const select = custom.current!.form!.elements.namedItem("sector") as HTMLSelectElement;
    custom.current!.required = select.value === otherSector;
  };
  // The kept draft fills the fields before this, because its part comes first in the form.
  useEffect(update, []);

  return (
    <span className="group">
      <Blank
        id="sector"
        name="sector"
        label="Field or sector"
        required
        defaultValue={listed ? (value ?? "") : otherSector}
        onChange={update}
      >
        <option value="" disabled>
          which field?
        </option>
        <option value={otherSector}>something else:</option>
        {sectors.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </Blank>
      <span className="hidden group-has-[option[value=other]:checked]:inline">
        {" "}
        <input
          ref={custom}
          id="customSector"
          name="customSector"
          aria-label="Your own words"
          placeholder="your own words"
          maxLength={maxSector}
          defaultValue={listed ? "" : value}
          className="blank w-[9em] bg-transparent outline-none placeholder:text-muted focus-visible:border-ink"
        />
      </span>
    </span>
  );
}
