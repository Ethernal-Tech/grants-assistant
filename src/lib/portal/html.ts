import sanitize from "sanitize-html";

const SAFE_LINK = /^(https?:\/\/|mailto:)/i;

/** With `site`, relative links become links to it. */
export function cleanHtml(html: string, site?: string): string {
  return sanitize(html, {
    allowedTags: [
      "h1", "h2", "h3", "h4", "h5", "h6", "p", "br", "ul", "ol", "li",
      "table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td",
      "strong", "b", "em", "i", "u", "sub", "sup", "a",
    ],
    allowedAttributes: { a: ["href", "target", "rel"], th: ["colspan", "rowspan"], td: ["colspan", "rowspan"] },
    allowedSchemes: ["http", "https", "mailto"],
    transformTags: {
      // Relative links would point into our own app, so only absolute ones stay.
      a: (tagName, { href = "" }) => {
        const attribs: sanitize.Attributes = {};
        if (site && /^\/(?!\/)/.test(href)) href = site + href;
        if (SAFE_LINK.test(href)) Object.assign(attribs, { href, target: "_blank", rel: "noopener noreferrer" });
        return { tagName, attribs };
      },
    },
  }).trim();
}
