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

export const entrySort = (a: SortableEntry, b: SortableEntry): number => {
  if (a.obsolete !== true && b.obsolete === true) return -1;
  if (a.obsolete === true && b.obsolete !== true) return 1;
  let f = compare(a.part, b.part);
  if (f !== 0) return f;
  for (let i = 0; i < a.meanings.length && i < b.meanings.length; i++) {
    f = compare(a.meanings[i]?.eng ?? "", b.meanings[i]?.eng ?? "");
    if (f !== 0) return f;
  }
  return a.meanings.length - b.meanings.length;
};
