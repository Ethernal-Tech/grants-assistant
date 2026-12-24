/**
 * Puts the portal's headings below the section's own (the highest level used becomes h3) and
 * lets the keyboard reach tables, which scroll; the role keeps Safari reading them as tables.
 * Links without words would be empty boxes, so only what is in them stays.
 * Otherwise only tag names and attributes change: portal markup could close an added element early.
 * The sanitiser leaves these tags without attributes, so plain matching is enough.
 */
export function forReading(html: string): string {
  const top = Math.min(...Array.from(html.matchAll(/<h([1-6])>/g), (match) => Number(match[1])));
  return html
    .replace(
      /<a\b[^>]*>((?:\s|&nbsp;|&#160;|\u200b|<br ?\/?>|<\/?(?:b|i|u|em|strong|span|sub|sup)>)*)<\/a>/g,
      "$1",
    )
    .replace(
      /<(\/?)h([1-6])>/g,
      (_, slash, level) => `<${slash}h${Math.min(Number(level) - top + 3, 6)}>`,
    )
    .replaceAll("<table>", '<table tabindex="0" role="table">');
}
