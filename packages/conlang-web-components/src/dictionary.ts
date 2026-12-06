import { type KeyValue } from "./config";
import { type Meaning } from "./site/types";

interface SortableEntry {
  part: string;
  obsolete?: boolean;
  meanings: readonly Pick<Meaning, "eng">[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const compare = (a: string, b: string): number => (((a as any) > b) as any) - (((a as any) < b) as any);

const PREFIX_REGEX = /^(?:\((.*?)\) )?(.*)$/;

export function prefixSplit(eng: string): [prefix: string | undefined, rest: string] {
  const [, p, r] = eng.match(PREFIX_REGEX)!;
  return [p, r];
}

/**
 * Dictionary order: obsolete entries last, then by part in the config's order (undeclared parts after the declared
 * ones, by key), then by each meaning in turn.
 */
export function entrySort(parts: KeyValue): (a: SortableEntry, b: SortableEntry) => number {
  const rank = new Map(Object.keys(parts).map((key, i) => [key, i]));
  const partRank = (part: string) => rank.get(part) ?? rank.size;
  return (a, b) => {
    if (a.obsolete !== true && b.obsolete === true) return -1;
    if (a.obsolete === true && b.obsolete !== true) return 1;
    let f = partRank(a.part) - partRank(b.part) || compare(a.part, b.part);
    if (f !== 0) return f;
    for (let i = 0; i < a.meanings.length && i < b.meanings.length; i++) {
      f = compare(a.meanings[i]?.eng ?? "", b.meanings[i]?.eng ?? "");
      if (f !== 0) return f;
    }
    return a.meanings.length - b.meanings.length;
  };
}
