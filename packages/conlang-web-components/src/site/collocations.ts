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

/** The words of a collocation's lemma that are a member's lemma, for showing it in bold. */
export function lemmaParts(lemma: string, member: string): { text: string; member: boolean }[] {
  return lemma.split(/( )/).map((text) => ({ text, member: text === member }));
}
