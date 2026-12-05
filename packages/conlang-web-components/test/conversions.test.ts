import { describe, expect, it } from "vitest";

import { conversionIndex, groupedEntries } from "../src/site/conversions";
import { AnyEntry } from "../src/site/types";

function entry(hash: string, convertedFrom?: string, lemma = "kee") {
  return { hash, lemma, stored: { convertedFrom } } as unknown as AnyEntry;
}

const hashes = (entries: readonly { hash: string }[]) => entries.map((e) => e.hash);

describe("conversionIndex", () => {
  const adj = entry("adj");
  const prep = entry("prep", "adj");
  const conj = entry("conj", "prep");
  const other = entry("other");
  const entries = [conj, adj, other, prep];
  const index = conversionIndex(entries);

  it("finds each entry's source and root", () => {
    expect(index.parent(adj)).toBeUndefined();
    expect(index.parent(conj)).toBe(prep);
    expect(index.root(conj)).toBe(adj);
    expect(index.root(other)).toBe(other);
  });

  it("lists a group from its root, each entry after its source", () => {
    expect(hashes(index.group(conj))).toEqual(["adj", "prep", "conj"]);
    expect(hashes(index.group(other))).toEqual(["other"]);
  });

  it("lists an entry with everything converted from it", () => {
    expect(hashes(index.subtree(prep))).toEqual(["prep", "conj"]);
    expect(hashes(index.subtree(conj))).toEqual(["conj"]);
  });

  it("orders a lemma's entries by group", () => {
    expect(hashes(groupedEntries(index, entries))).toEqual(["adj", "prep", "conj", "other"]);
  });

  it("treats an entry with a missing source or another lemma as a root", () => {
    const missing = entry("a", "nowhere");
    const elsewhere = entry("b", "c");
    const c = entry("c", undefined, "hǒm");
    const index = conversionIndex([missing, elsewhere, c]);
    expect(index.problem(missing)).toBe("missing");
    expect(index.problem(elsewhere)).toBe("lemma");
    expect(index.root(missing)).toBe(missing);
    expect(index.root(elsewhere)).toBe(elsewhere);
    expect(index.problem(c)).toBeUndefined();
  });

  it("breaks a cycle, keeping the entries that lead into it", () => {
    const a = entry("a", "b");
    const b = entry("b", "a");
    const c = entry("c", "a");
    const self = entry("s", "s");
    const index = conversionIndex([a, b, c, self]);
    expect(index.problem(a)).toBe("cycle");
    expect(index.problem(b)).toBe("cycle");
    expect(index.problem(self)).toBe("cycle");
    expect(index.problem(c)).toBeUndefined();
    expect(index.root(c)).toBe(a);
    expect(hashes(index.group(a))).toEqual(["a", "c"]);
    expect(index.root(b)).toBe(b);
  });
});
