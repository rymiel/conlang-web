/**
 * A source word and its gloss, paired by position in a translation's first two lines. A half is `undefined` when its
 * line has fewer tokens.
 */
export interface GlossToken {
  source: string | undefined;
  gloss: string | undefined;
}

/** A dictionary word as a token, with whether it's a suffix, which joins a token instead of making its own. */
export interface WordToken {
  source: string;
  gloss: string;
  suffix: boolean;
}

/**
 * The current token, after which words are inserted: its index, `"start"` for the slot before the first, or `null` for
 * none, which inserts at the end.
 */
export type TokenCursor = number | "start" | null;

const split = (line: string): string[] => (line === "" ? [] : line.split(" "));

export function splitTokens(source: string, gloss: string): GlossToken[] {
  const s = split(source);
  const g = split(gloss);
  return Array.from({ length: Math.max(s.length, g.length) }, (_, i) => ({ source: s.at(i), gloss: g.at(i) }));
}

/** The inverse of `splitTokens`: a missing half before the end of its line is written as empty. */
export function joinTokens(tokens: readonly GlossToken[]): { source: string; gloss: string } {
  const line = (halves: (string | undefined)[]) => {
    let end = halves.length;
    while (end > 0 && halves[end - 1] === undefined) end--;
    return halves
      .slice(0, end)
      .map((h) => h ?? "")
      .join(" ");
  };
  return { source: line(tokens.map((t) => t.source)), gloss: line(tokens.map((t) => t.gloss)) };
}

const isEmpty = (t: GlossToken) => !t.source && !t.gloss;

function normalizeEng(eng: string): string {
  return eng.replace(/^to /, "").replaceAll(" ", "_");
}

export function wordToken(
  entry: { hash: string; lemma: string; gloss?: string; meanings: readonly { eng: string }[] },
  active: string | undefined,
): WordToken {
  const suffix = entry.lemma.startsWith("-");
  const source = entry.lemma.replaceAll(" ", "_");
  const gloss = entry.gloss ?? normalizeEng(entry.meanings.at(0)?.eng ?? "?");
  return {
    source: entry.hash === active ? `*${source}` : source,
    gloss: suffix ? `-${gloss}` : gloss,
    suffix,
  };
}

export interface TokenEdit {
  tokens: GlossToken[];
  cursor: TokenCursor;
}

/**
 * Inserts a word after the cursor and makes it current, or joins a suffix to the current token (the last with no
 * cursor, the first from the start slot). With no cursor, trailing empty tokens are dropped first.
 */
export function addWord(tokens: readonly GlossToken[], cursor: TokenCursor, word: WordToken): TokenEdit {
  const next = [...tokens];
  if (cursor === null) {
    while (next.length > 0 && isEmpty(next[next.length - 1])) next.pop();
  }
  const token = { source: word.source, gloss: word.gloss };
  if (word.suffix && next.length > 0) {
    const index = cursor === null ? next.length - 1 : cursor === "start" ? 0 : cursor;
    const { source, gloss } = next[index];
    next[index] = { source: (source ?? "") + token.source, gloss: (gloss ?? "") + token.gloss };
    return { tokens: next, cursor: index };
  }
  const index = cursor === null ? next.length : cursor === "start" ? 0 : cursor + 1;
  next.splice(index, 0, token);
  return { tokens: next, cursor: index };
}

/** Removes a token; the one before it becomes current, or the start slot for the first. */
export function removeToken(tokens: readonly GlossToken[], index: number): TokenEdit {
  return { tokens: tokens.filter((_, i) => i !== index), cursor: index > 0 ? index - 1 : "start" };
}

/** Moves a token one place left or right, where there's room; it stays current. */
export function moveToken(tokens: readonly GlossToken[], index: number, by: -1 | 1): TokenEdit {
  const to = index + by;
  if (to < 0 || to >= tokens.length) return { tokens: [...tokens], cursor: index };
  const next = [...tokens];
  [next[index], next[to]] = [next[to], next[index]];
  return { tokens: next, cursor: to };
}

/** Sets one half of a token. A space becomes `_`, since it would split only one line. */
export function setToken(
  tokens: readonly GlossToken[],
  index: number,
  half: keyof GlossToken,
  value: string,
): GlossToken[] {
  return tokens.map((t, i) => (i === index ? { ...t, [half]: value.replaceAll(" ", "_") } : t));
}
