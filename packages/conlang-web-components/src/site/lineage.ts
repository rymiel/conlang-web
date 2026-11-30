import { AnyApiWord } from "../apiTypes";
import { DESCENT, Descent, LanguageId } from "./languages";
import { AnyEntry } from "./types";

type LinkedWord = Pick<AnyEntry, "hash" | "stored">;

export function ancestryOf(id: LanguageId, descent: readonly Descent[] = DESCENT): readonly Descent[] {
  return descent.filter((d) => d.descendant === id);
}

export function descendancyOf(id: LanguageId, descent: readonly Descent[] = DESCENT): readonly Descent[] {
  return descent.filter((d) => d.ancestor === id);
}

export function linkOf(word: AnyApiWord, field: string): unknown {
  return (word as unknown as Record<string, unknown>)[field];
}

export function findAncestors<T extends LinkedWord>(
  entry: Pick<LinkedWord, "hash">,
  ancestors: readonly T[],
  field: string,
): T[] {
  return ancestors.filter((a) => linkOf(a.stored, field) === entry.hash);
}

export function findDescendants<T extends LinkedWord>(
  entry: LinkedWord,
  descendants: readonly T[],
  field: string,
): T[] {
  const link = linkOf(entry.stored, field);
  return typeof link === "string" ? descendants.filter((d) => d.hash === link) : [];
}
