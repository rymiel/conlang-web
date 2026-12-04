import { describe, expect, it, vi } from "vitest";

import { createTransformConfig, KNOWN_PIPELINES, partAnchors, sharesHeader } from "../src/site/transform";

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

describe("sharesHeader", () => {
  it("shares a single entry's header", () => {
    expect(sharesHeader([{ phonemic: "er" }])).toBe(true);
  });

  it("shares the header of identical entries", () => {
    const entry = { script: "x", phonemic: "er", phonetic: "er" };
    expect(sharesHeader([entry, { ...entry }, { ...entry }])).toBe(true);
  });

  it("splits the header when any line differs", () => {
    const entry = { script: "x", phonemic: "er", phonetic: "er" };
    expect(sharesHeader([entry, { ...entry, phonetic: "ɐr" }])).toBe(false);
    expect(sharesHeader([entry, { ...entry, phonemic: "ɐr" }])).toBe(false);
    expect(sharesHeader([entry, { ...entry, script: "y" }])).toBe(false);
    expect(sharesHeader([entry, entry, { ...entry, phonetic: undefined }])).toBe(false);
  });
});

describe("createTransformConfig", () => {
  const load = (pipelines: Record<string, string>) =>
    createTransformConfig(KNOWN_PIPELINES)({ pipelines: { groups: {}, pipelines } });

  it("runs the pipelines on each word of a sentence", () => {
    const config = load({ phonemic: "a -> b", phonetic: "a -> c" });
    expect(config.phonemic("a a, a")).toBe("b b | b");
    expect(config.phonetic?.("a")).toBe("c");
  });

  it("runs none of them while any has a load error", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const config = load({ phonemic: "a -> b", phonetic: "@bogus" });
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
    expect(config.pipelines.names).toEqual([]);
    expect(config.phonemic("a")).toBe("a");
    expect(config.phonetic).toBeUndefined();
  });
});
