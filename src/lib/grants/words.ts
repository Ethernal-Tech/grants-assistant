/**
 * Runs of letters and digits, in lower case and without accents, so č, ć, š and ž can be typed
 * plain. Grants and searches are both split here.
 */
export function splitWords(text: string): string[] {
  return (
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .match(/[\p{L}\p{N}]{1,100}/gu) ?? []
  );
}
