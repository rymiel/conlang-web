import { describe, expect, it } from "vitest";

import { ApiSection } from "../src/apiTypes";
import { Example } from "../src/site/translations";
import { Entry } from "../src/site/types";
import {
  Derivation,
  derivedTerms,
  etymologyLinks,
  exampleTokens,
  flattenDerivations,
  indexExamples,
  indexLinks,
  markSource,
  mentionsOf,
  sharedRoots,
} from "../src/site/usages";

function section(hash: string, title: string, content: string): ApiSection {
  return { hash, title, content } as ApiSection;
}

function entry(
  hash: string,
  sections: readonly ApiSection[] = [],
  meanings: readonly (readonly ApiSection[])[] = [],
): Entry {
  return { hash, sections, meanings: meanings.map((s) => ({ sections: s })) } as unknown as Entry;
}

describe("indexLinks", () => {
  const root = entry("root");
  const compound = entry("compound", [section("s1", "etymology", "From [root] + [root(-x)] + [other]")]);
  const meaning = entry(
    "meaning",
    [section("s5", "coordinate", "[root]")],
    [[section("s2", "usage", "[root]"), section("s3", "translation", "[root]")]],
  );
  const own = entry("own", [section("s4", "usage", "[own] and [solerian:root] and [fengrim:root]")]);
  const picked = entry("picked", [section("s6", "etymology", "From [root#m2] + [root!]")]);
  const index = indexLinks([root, compound, meaning, own, picked], "See [root].", "solerian");

  it("lists each linking section once, with its meaning number", () => {
    expect(mentionsOf(index, "solerian", root).map((m) => [m.entry.hash, m.meaning, m.section.hash])).toEqual([
      ["compound", undefined, "s1"],
      ["meaning", 1, "s2"],
      ["own", undefined, "s4"],
      ["picked", undefined, "s6"],
    ]);
  });

  it("indexes links to a meaning under the meaning too", () => {
    expect(mentionsOf(index, "solerian", root, "m2").map((m) => m.section.hash)).toEqual(["s6"]);
    expect(mentionsOf(index, "solerian", root, "m1")).toEqual([]);
  });

  it("keeps other languages' links apart", () => {
    expect(mentionsOf(index, "fengrim", root).map((m) => m.section.hash)).toEqual(["s4"]);
  });

  it("leaves out the word's own sections", () => {
    expect(mentionsOf(index, "solerian", own)).toEqual([]);
  });

  it("indexes the docs", () => {
    expect([...index.docs]).toEqual(["solerian:root"]);
  });
});

describe("derivedTerms", () => {
  const etymology = (hash: string, content: string) => [section(`e-${hash}`, "etymology", content)];
  const shape = (tree: readonly Derivation[]): unknown[] =>
    tree.map((d) => (d.children.length > 0 ? [d.entry.hash, shape(d.children)] : d.entry.hash));
  const words = [
    entry("root"),
    entry("a", etymology("a", "From [root] + [root]")),
    entry("b", etymology("b", "From [a] + [root]")),
    entry("c", [...etymology("c", "From [b]"), section("u", "usage", "Compare [root]")]),
    entry("x", etymology("x", "From [y]")),
    entry("y", etymology("y", "From [x]")),
    entry("d", etymology("d", "From [root] + [fengrim:z] + [d] + [missing]")),
  ];
  const index = indexLinks(words, "", "solerian");
  const hashes = (found: readonly Entry[]) => found.map((e) => e.hash);

  it("follows etymologies through every level", () => {
    expect(shape(derivedTerms(index, "solerian", entry("root")))).toEqual([["a", [["b", ["c"]]]], ["b", ["c"]], "d"]);
  });

  it("ignores other sections", () => {
    expect(derivedTerms(index, "solerian", entry("c"))).toEqual([]);
  });

  it("stops at cycles", () => {
    expect(shape(derivedTerms(index, "solerian", entry("x")))).toEqual(["y"]);
  });

  it("flattens a tree without repeats", () => {
    expect(hashes(flattenDerivations(derivedTerms(index, "solerian", entry("root"))))).toEqual(["a", "b", "c", "d"]);
  });

  it("finds the roots an etymology links to in its own language", () => {
    expect(etymologyLinks(words[6], "solerian")).toEqual(["root", "missing"]);
    expect(etymologyLinks(words[3], "solerian")).toEqual(["b"]);
  });

  it("derives only from an etymology's first line", () => {
    const analogy = [entry("root"), entry("n", etymology("n", "From [a]\n\nBy analogy with [root]")), entry("a")];
    const analogyIndex = indexLinks(analogy, "", "solerian");
    expect(etymologyLinks(analogy[1], "solerian")).toEqual(["a"]);
    expect(derivedTerms(analogyIndex, "solerian", entry("root"))).toEqual([]);
    expect(hashes(flattenDerivations(derivedTerms(analogyIndex, "solerian", entry("a"))))).toEqual(["n"]);
  });

  it("groups the other words from each root", () => {
    const groups = sharedRoots(index, "solerian", words[2], words);
    expect(groups.map((g) => [g.root.hash, hashes(g.members)])).toEqual([
      ["b", ["c"]],
      ["a", ["a", "c"]],
      ["root", ["root", "a", "c", "d"]],
    ]);
  });
});

describe("exampleTokens", () => {
  it("removes morpheme boundaries and the headword mark", () => {
    expect(exampleTokens("*skéx-ir sa fy-nast-ésa")).toEqual([
      { segment: 0, words: ["skéxir"] },
      { segment: 2, words: ["sa"] },
      { segment: 4, words: ["fynastésa"] },
    ]);
  });

  it("splits clitics", () => {
    expect(exampleTokens("a-ir=Mími").map((t) => t.words)).toEqual([["air"], ["Mími"]]);
  });

  it("looks up a multi-word token whole and in parts", () => {
    expect(exampleTokens("wá_tjī_hōok")[0].words).toEqual(["wá tjī hōok", "wá", "tjī", "hōok"]);
  });

  it("looks up an infix on its own and in place", () => {
    expect(exampleTokens("lem<sāp>_mǐt")[0].words).toEqual(["lem mǐt", "lem", "mǐt", "sāp", "lemsāp mǐt", "lemsāp"]);
  });

  it("drops punctuation", () => {
    expect(exampleTokens("“lem, sa?”").map((t) => t.words)).toEqual([["lem"], ["sa"]]);
  });

  it("skips null segments", () => {
    expect(exampleTokens("hom lem-jēs ∅ *jan lem-∅").map((t) => t.words)).toEqual([
      ["hom"],
      ["lemjēs"],
      ["jan"],
      ["lem"],
    ]);
  });
});

describe("markSource", () => {
  it("moves the headword mark to the given segments", () => {
    expect(markSource("ar=Émi *skéx-ir sa", new Set([2, 6]))).toBe("ar=*Émi skéx-ir *sa");
  });

  it("marks after leading punctuation", () => {
    expect(markSource("“lem sa”", new Set([0]))).toBe("“*lem sa”");
  });
});

describe("indexExamples", () => {
  const owner = entry("owner");
  const verb = entry("verb");
  const noun = entry("noun");
  const words: Record<string, Entry[]> = { owner: [owner], verbed: [verb], noun: [noun], nouns: [noun] };
  const examples: Example[] = [
    { entry: owner, nth: 2, sections: [section("t1", "translation", "*owner verb-ed noun noun-s\ng\nt")] },
  ];
  const index = indexExamples(examples, (word) => words[word] ?? []);

  it("records each matched word with its segments", () => {
    expect(index.get("verb")?.map((u) => [u.entry.hash, u.nth, u.section.hash, [...u.segments]])).toEqual([
      ["owner", 2, "t1", [2]],
    ]);
    expect([...(index.get("noun")?.[0].segments ?? [])]).toEqual([4, 6]);
  });

  it("includes the owner's own examples", () => {
    expect([...(index.get("owner")?.[0].segments ?? [])]).toEqual([0]);
  });
});
