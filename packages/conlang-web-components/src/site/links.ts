export const WORD_LINK = /\[(?:([a-z-]+):)?([A-Za-z0-9_-]+)(?:\(([^)]+)\))?\]/g;

const ESCAPED_BRACKET = "\uE000";

/** Hides each escaped `\[` behind a private-use character, so `WORD_LINK` can't match it. */
export function hideEscapes(text: string): string {
  return text.replaceAll("\\[", ESCAPED_BRACKET);
}

/** Puts back what `hideEscapes` hid, as a plain `[` or as `as`. */
export function showEscapes(text: string, as = "["): string {
  return text.replaceAll(ESCAPED_BRACKET, as);
}

export interface ParsedWordLink {
  readonly language: string | undefined;
  readonly hash: string;
}

export function parseWordLinks(text: string): ParsedWordLink[] {
  return [...hideEscapes(text).matchAll(WORD_LINK)].map(([, language, hash]) => ({ language, hash }));
}
