/** A quote from the official text with the lines it stands under, or the warning that there is none. */
export function Passage({ quote, under }: { quote: string | null; under: string[] }) {
  if (quote === null) {
    return (
      <p className="mt-1 text-sm font-medium">
        <span aria-hidden="true">⚠ </span>No matching passage found, check the official page
      </p>
    );
  }
  return (
    <blockquote className="mt-1 text-sm text-muted">
      {under.length > 0 && `Under ${under.map((lead) => `“${lead}”`).join(" › ")}: `}
      {`“${quote}”`}
    </blockquote>
  );
}
