import { AnyApiWord } from "../apiTypes";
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

/** Items in the order their lemmas come in a collocation's lemma, those not in it last, in their own order. */
export function inLemmaOrder<T>(lemma: string, items: readonly T[], lemmaOf: (item: T) => string | undefined): T[] {
  const words = lemma.split(" ");
  const position = (item: T) => {
    const found = words.indexOf(lemmaOf(item) ?? "");
    return found === -1 ? words.length : found;
  };
  return [...items].sort((a, b) => position(a) - position(b));
}

/** A collocation's lemma with a new member's lemma added at the end. */
export function appendMember(lemma: string, member: string): string {
  const rest = lemma.trimEnd();
  return rest === "" ? member : `${rest} ${member}`;
}

/** The words of a collocation's lemma that are a member's lemma, for showing it in bold. */
export function lemmaParts(lemma: string, member: string): { text: string; member: boolean }[] {
  return lemma.split(/( )/).map((text) => ({ text, member: text === member }));
}
