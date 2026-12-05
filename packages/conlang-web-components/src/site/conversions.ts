import { cached } from "../util";
import { useData } from "./context";
import { AnyEntry, Entry } from "./types";

/** Why an entry's `convertedFrom` doesn't count: no such entry, another lemma, or converted from the entry itself. */
export type ConversionProblem = "missing" | "lemma" | "cycle";

export interface Conversions<E extends AnyEntry> {
  /** The entry it was converted from, when the link is valid. */
  parent(entry: E): E | undefined;
  root(entry: E): E;
  /** The entry's group: its root, then each entry after the one it was converted from. */
  group(entry: E): readonly E[];
  /** The entry and every entry converted from it, directly or not. */
  subtree(entry: E): readonly E[];
  problem(entry: E): ConversionProblem | undefined;
}

export function conversionIndex<E extends AnyEntry>(entries: readonly E[]): Conversions<E> {
  const byHash = new Map(entries.map((e) => [e.hash, e]));
  const problems = new Map<string, ConversionProblem>();
  const target = (e: E): E | undefined => {
    const from = e.stored.convertedFrom;
    if (from === undefined) return undefined;
    const found = byHash.get(from);
    if (found === undefined) problems.set(e.hash, "missing");
    else if (found.lemma !== e.lemma) problems.set(e.hash, "lemma");
    else return found;
    return undefined;
  };
  const targets = new Map(entries.map((e) => [e.hash, target(e)]));

  const parents = new Map<string, E>();
  for (const e of entries) {
    const seen = new Set<string>();
    let at = targets.get(e.hash);
    while (at !== undefined && at.hash !== e.hash && !seen.has(at.hash)) {
      seen.add(at.hash);
      at = targets.get(at.hash);
    }
    if (at?.hash === e.hash) problems.set(e.hash, "cycle");
    else {
      const parent = targets.get(e.hash);
      if (parent !== undefined) parents.set(e.hash, parent);
    }
  }

  const children = new Map<string, E[]>();
  for (const e of entries) {
    const parent = parents.get(e.hash);
    if (parent !== undefined) children.set(parent.hash, [...(children.get(parent.hash) ?? []), e]);
  }
  const subtree = (e: E): E[] => [e, ...(children.get(e.hash) ?? []).flatMap(subtree)];
  const root = (e: E): E => {
    const parent = parents.get(e.hash);
    return parent === undefined ? e : root(parent);
  };

  return {
    parent: (e) => parents.get(e.hash),
    root,
    group: (e) => subtree(root(e)),
    subtree,
    problem: (e) => problems.get(e.hash),
  };
}

const conversionCache = new WeakMap<readonly AnyEntry[], Conversions<AnyEntry>>();

/** The conversion index of a language's entries, built once per data load. */
export function conversionsOf<E extends AnyEntry>(entries: readonly E[]): Conversions<E> {
  return cached(conversionCache, entries, () => conversionIndex(entries)) as unknown as Conversions<E>;
}

export function useConversions(): Conversions<Entry> {
  return conversionsOf(useData().entries);
}

/** A lemma's entries by group: each root in order, followed by its group. */
export function groupedEntries<E extends AnyEntry>(conversions: Conversions<E>, entries: readonly E[]): E[] {
  return entries.filter((e) => conversions.root(e) === e).flatMap((root) => conversions.group(root));
}
