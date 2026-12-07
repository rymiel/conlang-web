export const WORD_LINK = /\[(?:([a-z-]+):)?([A-Za-z0-9_-]+)(?:#([A-Za-z0-9_-]+)|(!))?(?:\(([^)]+)\))?\]/g;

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
  /** The hash of the meaning to show, instead of the first. */
  readonly meaning: string | undefined;
  /** `!`: show no meaning. */
  readonly bare: boolean;
  readonly label: string | undefined;
}

/** A `WORD_LINK` match: the whole match, then its groups. */
type WordLinkMatch = readonly (string | undefined)[];

export function readWordLink([, language, hash, meaning, bang, label]: WordLinkMatch): ParsedWordLink {
  return { language, hash: hash!, meaning, bare: bang !== undefined, label };
}

export function parseWordLinks(text: string): ParsedWordLink[] {
  return [...hideEscapes(text).matchAll(WORD_LINK)].map(readWordLink);
}

/** A meaning as a link shows it: without one trailing parenthetical, unless that's all there is. */
export function shortMeaning(eng: string): string {
  return eng.replace(/\s*\([^()]*\)$/, "") || eng;
}

/** What a link shows after the word: `undefined` for nothing, `null` for an unknown meaning. */
export function linkMeaning(
  link: Pick<ParsedWordLink, "meaning" | "bare">,
  meanings: readonly { readonly hash: string; readonly eng: string }[],
): string | undefined | null {
  if (link.bare) return undefined;
  if (link.meaning === undefined) return meanings[0] && shortMeaning(meanings[0].eng);
  const meaning = meanings.find((m) => m.hash === link.meaning);
  return meaning ? shortMeaning(meaning.eng) : null;
}

/** Writes a link back as text, the inverse of `readWordLink`. */
export function formatWordLink({ language, hash, meaning, bare, label }: ParsedWordLink): string {
  const choice = bare ? "!" : meaning !== undefined ? `#${meaning}` : "";
  return `[${language === undefined ? "" : `${language}:`}${hash}${choice}${label === undefined ? "" : `(${label})`}]`;
}

export interface LinkAt {
  readonly start: number;
  readonly end: number;
  readonly link: ParsedWordLink;
}

/** The link that contains the selection from `start` to `end`, counting a caret right after its `]` as inside. */
export function linkAt(text: string, start: number, end = start): LinkAt | undefined {
  // Unlike `hideEscapes`, keeps the offsets.
  const masked = text.replaceAll("\\[", `\\${ESCAPED_BRACKET}`);
  for (const match of masked.matchAll(WORD_LINK)) {
    const linkStart = match.index;
    const linkEnd = linkStart + match[0].length;
    if (linkStart < start && end <= linkEnd) return { start: linkStart, end: linkEnd, link: readWordLink(match) };
  }
  return undefined;
}
