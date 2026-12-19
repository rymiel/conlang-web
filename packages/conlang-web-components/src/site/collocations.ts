import { AnyApiWord } from "../apiTypes";
import { lemmaWords } from "../lang/word";
import { AnyEntry } from "./types";

export interface Collocations<E extends AnyEntry> {
  /** The collocations a word is a member of, or that use one of its meanings when given. */
  of(word: string, meaning?: string): readonly E[];
}

/** Whether a word is a collocation: one with members. */
export function isCollocation(word: Pick<AnyApiWord, "members">): boolean {
  return (word.members?.length ?? 0) > 0;
}

export function collocationIndex<E extends AnyEntry>(entries: readonly E[]): Collocations<E> {
  const index = new Map<string, E[]>();
  const add = (key: string, entry: E) => {
    const found = index.get(key);
    if (found === undefined) index.set(key, [entry]);
    else if (!found.includes(entry)) found.push(entry);
  };
  for (const entry of entries) {
    for (const member of entry.stored.members ?? []) {
      add(member.word, entry);
      add(`${member.word}#${member.meaning}`, entry);
    }
  }
  return { of: (word, meaning) => index.get(meaning === undefined ? word : `${word}#${meaning}`) ?? [] };
}

/** The part most collocations use, for a new one. */
export function collocationPart(entries: readonly AnyEntry[]): string | undefined {
  const counts = new Map<string, number>();
  for (const e of entries) if (isCollocation(e.stored)) counts.set(e.part, (counts.get(e.part) ?? 0) + 1);
  let best: string | undefined;
  for (const [part, count] of counts) if (best === undefined || count > counts.get(best)!) best = part;
  return best;
}

/** The entries a written form can be, such as through the site's reverse lookup. */
export type FormLookup = (form: string) => readonly Pick<AnyEntry, "hash">[];

/** A run of a lemma's words, from `start` up to `end`. */
export interface WordSpan {
  readonly start: number;
  readonly end: number;
}

/**
 * Where a member is written in a collocation's lemma: the first run of whole words that `lookup` finds it in, the
 * longest at each start, so a member with a multi-word lemma, or written inflected, is still found.
 */
export function findMember(lemma: string, member: string, lookup: FormLookup): WordSpan | undefined {
  const words = lemmaWords(lemma);
  for (let start = 0; start < words.length; start++) {
    for (let end = words.length; end > start; end--) {
      if (lookup(words.slice(start, end).join(" ")).some((e) => e.hash === member)) return { start, end };
    }
  }
  return undefined;
}

/** Items in the order they're found in a collocation's lemma, those not in it last, in their own order. */
export function inLemmaOrder<T>(items: readonly T[], span: (item: T) => WordSpan | undefined): T[] {
  const position = (item: T) => span(item)?.start ?? Infinity;
  return [...items].sort((a, b) => position(a) - position(b));
}

/** A collocation's lemma with a new member's lemma added at the end. */
export function appendMember(lemma: string, member: string): string {
  const rest = lemma.trimEnd();
  return rest === "" ? member : `${rest} ${member}`;
}

/** A collocation's lemma in pieces, with the member's words, and the spaces between them, marked for bold. */
export function lemmaParts(lemma: string, span: WordSpan | undefined): { text: string; member: boolean }[] {
  const parts: { text: string; member: boolean }[] = [];
  const add = (text: string, member: boolean) => {
    const last = parts.at(-1);
    if (last?.member === member) parts[parts.length - 1] = { text: last.text + text, member };
    else parts.push({ text, member });
  };
  lemmaWords(lemma).forEach((word, i) => {
    const member = span !== undefined && i >= span.start && i < span.end;
    if (i > 0) add(" ", member && i > span!.start);
    add(word, member);
  });
  return parts;
}
