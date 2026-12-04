import { AnyApiWord, DescentLink } from "../apiTypes";
import { DESCENT, Descent, LanguageId } from "./languages";
import { AnyEntry } from "./types";

type LinkedWord = Pick<AnyEntry, "hash" | "stored">;

export function ancestryOf(id: LanguageId, descent: readonly Descent[] = DESCENT): readonly Descent[] {
  return descent.filter((d) => d.descendant === id);
}

export function descendancyOf(id: LanguageId, descent: readonly Descent[] = DESCENT): readonly Descent[] {
  return descent.filter((d) => d.ancestor === id);
}

/** A word's link to its word in `descendant`: the link, `null` for none, or `undefined` for unknown. */
export function descentLink(word: AnyApiWord, descendant: LanguageId): DescentLink | null | undefined {
  return word.descendants?.[descendant];
}

export type DescentState = "linked" | "irregular" | "none" | "unknown";

export function descentState(word: AnyApiWord, descendant: LanguageId): DescentState {
  const link = descentLink(word, descendant);
  if (link === undefined) return "unknown";
  if (link === null) return "none";
  return link.expected === undefined ? "linked" : "irregular";
}

/**
 * How a link compares with the sound changes' prediction: `regular` and `irregular` agree with it, `mismatch` is a
 * regular link that doesn't, `outdated` an irregular mark the sound changes now give the lemma for, and `moved` an
 * irregular mark whose prediction changed since.
 */
export type DescentCheck = "regular" | "mismatch" | "irregular" | "outdated" | "moved";

export function comparableForm(form: string): string {
  return form.replaceAll("-", "");
}

export function checkDescent(link: DescentLink, predicted: string, lemma: string): DescentCheck {
  const prediction = comparableForm(predicted);
  const actual = comparableForm(lemma);
  if (link.expected === undefined) return prediction === actual ? "regular" : "mismatch";
  if (prediction === actual) return "outdated";
  return prediction === link.expected ? "irregular" : "moved";
}

/** The ancestor words linked to `entry`, which is a word of `descendant`. */
export function findAncestors<T extends LinkedWord>(
  entry: Pick<LinkedWord, "hash">,
  ancestors: readonly T[],
  descendant: LanguageId,
): T[] {
  return ancestors.filter((a) => descentLink(a.stored, descendant)?.word === entry.hash);
}

/** The words of `descendant` that `entry` is linked to. */
export function findDescendants<T extends LinkedWord>(
  entry: LinkedWord,
  descendants: readonly T[],
  descendant: LanguageId,
): T[] {
  const link = descentLink(entry.stored, descendant);
  return link ? descendants.filter((d) => d.hash === link.word) : [];
}
