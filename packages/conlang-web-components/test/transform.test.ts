import { describe, expect, it } from "vitest";

import { partAnchors } from "../src/site/transform";

const PARTS = { N: "Noun (pattern %)", NAME: "Onomatonym (pattern %)", adv: "Adverb", pn: "Proper noun" };

describe("partAnchors", () => {
  it("uses the short part name", () => {
    expect(
      partAnchors(
        [
          { lemma: "er", part: "N" },
          { lemma: "er", part: "NAME" },
        ],
        PARTS,
      ),
    ).toEqual(["Noun", "Onomatonym"]);
  });

  it("numbers the entries of a part after the lemma's first", () => {
    const words = [
      { lemma: "tir", part: "N" },
      { lemma: "tir", part: "N" },
      { lemma: "tir", part: "adv" },
      { lemma: "tom", part: "N" },
    ];
    expect(partAnchors(words, PARTS)).toEqual(["Noun", "Noun_2", "Adverb", "Noun"]);
  });

  it("replaces spaces and falls back to the part key", () => {
    expect(
      partAnchors(
        [
          { lemma: "a", part: "pn" },
          { lemma: "b", part: "x y" },
        ],
        PARTS,
      ),
    ).toEqual(["Proper_noun", "x_y"]);
  });
});
