import { describe, expect, it } from "vitest";

import { AnyApiWord } from "../src/apiTypes";
import { Descent } from "../src/site/languages";
import { ancestryOf, descendancyOf, findAncestors, findDescendants } from "../src/site/lineage";

function word(hash: string, fields: Record<string, unknown> = {}) {
  const stored = { hash, lemma: hash, part: "N", meanings: [], sections: [], ...fields } as unknown as AnyApiWord;
  return { hash, stored };
}

const DESCENT: readonly Descent[] = [
  { ancestor: "proto-fengrim", descendant: "fengrim", field: "modern" },
  { ancestor: "fengrim", descendant: "solerian", field: "origin" },
];

describe("relations", () => {
  it("finds the relations a language is the descendant in", () => {
    expect(ancestryOf("fengrim", DESCENT)).toEqual([DESCENT[0]]);
    expect(ancestryOf("proto-fengrim", DESCENT)).toEqual([]);
  });

  it("finds the relations a language is the ancestor in", () => {
    expect(descendancyOf("fengrim", DESCENT)).toEqual([DESCENT[1]]);
    expect(descendancyOf("solerian", DESCENT)).toEqual([]);
  });
});

describe("findAncestors", () => {
  const ancestors = [word("a", { modern: "x" }), word("b", { modern: null }), word("c"), word("d", { modern: "x" })];

  it("finds every ancestor whose field holds the entry's hash", () => {
    expect(findAncestors(word("x"), ancestors, "modern").map((a) => a.hash)).toEqual(["a", "d"]);
  });

  it("finds nothing for an unlinked entry", () => {
    expect(findAncestors(word("y"), ancestors, "modern")).toEqual([]);
  });

  it("reads only the given field", () => {
    expect(findAncestors(word("x"), ancestors, "origin")).toEqual([]);
  });
});

describe("findDescendants", () => {
  const descendants = [word("x"), word("y")];

  it("finds the descendant the field names", () => {
    expect(findDescendants(word("a", { modern: "y" }), descendants, "modern").map((d) => d.hash)).toEqual(["y"]);
  });

  it("finds nothing for null, a missing field or an unknown hash", () => {
    expect(findDescendants(word("a", { modern: null }), descendants, "modern")).toEqual([]);
    expect(findDescendants(word("a"), descendants, "modern")).toEqual([]);
    expect(findDescendants(word("a", { modern: "z" }), descendants, "modern")).toEqual([]);
  });
});
