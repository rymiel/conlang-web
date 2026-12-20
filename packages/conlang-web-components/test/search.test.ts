import { describe, expect, it } from "vitest";

import { PipelineSet } from "../src/lang/pipeline/set";
import { loadLabels } from "../src/site/labels";
import {
  FoldTable,
  foldTable,
  KeywordEntry,
  normalize,
  patternSource,
  prepareSearch,
  search,
  SearchableEntry,
  SearchKeyword,
  searchKeywords,
  senses,
  standardKeywords,
} from "../src/site/search";

type TestEntry = SearchableEntry & KeywordEntry & { readonly tags?: readonly string[] };

function word(lemma: string, ...meanings: (string | [prefix: string, eng: string])[]): TestEntry {
  return {
    lemma,
    part: "N",
    sections: [],
    meanings: meanings.map((m) =>
      typeof m === "string" ? { eng: m, sections: [] } : { prefix: m[0], eng: m[1], sections: [] },
    ),
  };
}

function run(
  entries: readonly TestEntry[],
  query: string,
  folds: FoldTable = [],
  extra: SearchKeyword<TestEntry>[] = [],
  phonetic = true,
) {
  const keywords = searchKeywords([...standardKeywords(entries, { N: "noun", V: "verb", "adv.": "adverb" }), ...extra]);
  return search(() => prepareSearch(entries, keywords), query, { folds, keywords, phonetic });
}

function lemmas(
  entries: readonly TestEntry[],
  query: string,
  folds: FoldTable = [],
  extra: SearchKeyword<TestEntry>[] = [],
): string[] | null {
  return run(entries, query, folds, extra).entries?.map((e) => e.lemma) ?? null;
}

function matches(value: string, text: string, { exact = false, folds = [] as FoldTable, skip = false } = {}): boolean {
  return new RegExp(patternSource(normalize(value), exact, folds, skip), "u").test(normalize(text));
}

const NG: FoldTable = [["ng", "ŋ"]];

describe("folding", () => {
  it("lets an unmarked letter match any marks", () => {
    for (const text of ["a", "á", "à", "ǎ", "ā"]) expect(matches("a", text)).toBe(true);
  });

  it("requires a typed mark", () => {
    expect(matches("á", "á")).toBe(true);
    expect(matches("á", "a")).toBe(false);
    expect(matches("á", "à")).toBe(false);
  });

  it("accepts a typed mark among others", () => {
    expect(matches("á", "ấ")).toBe(true);
  });

  it("treats composed and decomposed input the same", () => {
    expect(matches("á", "á")).toBe(true);
    expect(matches("á", "á", { exact: true })).toBe(true);
  });

  it("ignores case", () => {
    expect(matches("LEGAT", "Legat")).toBe(true);
  });

  it("folds a typed sequence in one direction only", () => {
    expect(matches("ng", "ŋa", { folds: NG })).toBe(true);
    expect(matches("ng", "nga", { folds: NG })).toBe(true);
    expect(matches("ŋ", "nga", { folds: NG })).toBe(false);
  });

  it("applies a longer typed sequence only without marks on it", () => {
    expect(matches("ńg", "ŋ", { folds: NG })).toBe(false);
    expect(matches("ńg", "ńg", { folds: NG })).toBe(true);
  });

  it("keeps the query's marks on a one-letter fold", () => {
    const folds: FoldTable = [["o", "ɔ"]];
    expect(matches("ó", "ɔ́", { folds })).toBe(true);
    expect(matches("ó", "ɔ", { folds })).toBe(false);
    expect(matches("o", "ɔ̀", { folds })).toBe(true);
  });

  it("allows several rows for one typed letter", () => {
    const folds: FoldTable = [
      ["e", "ɛ"],
      ["e", "ə"],
    ];
    expect(matches("e", "ɛ", { folds })).toBe(true);
    expect(matches("e", "ə", { folds })).toBe(true);
  });

  it("escapes regex syntax and keeps hyphens", () => {
    expect(matches("a.b", "a.b")).toBe(true);
    expect(matches("a.b", "axb")).toBe(false);
    expect(matches("-ŋa", "-ŋa")).toBe(true);
    expect(matches("(x)", "(x)")).toBe(true);
  });
});

describe("exact matching", () => {
  it("turns off mark folding but stays a substring match", () => {
    expect(matches("a", "ana", { exact: true })).toBe(true);
    expect(matches("a", "àna", { exact: true })).toBe(true);
    expect(matches("a", "àne", { exact: true })).toBe(false);
  });

  it("turns off the fold table", () => {
    expect(matches("ng", "ŋ", { exact: true, folds: NG })).toBe(false);
  });

  it("requires exactly the typed marks", () => {
    expect(matches("á", "ấ", { exact: true })).toBe(false);
  });
});

describe("foldTable", () => {
  const table = (tables: object) => foldTable(new PipelineSet({ groups: {}, pipelines: {}, tables } as never));

  it("reads the search table's columns", () => {
    expect(table({ search: { columns: ["typed", "matches"], rows: [["ng", "ŋ"]] } })).toEqual([["ng", "ŋ"]]);
  });

  it("unescapes and normalizes cells", () => {
    expect(table({ search: { columns: ["matches", "typed"], rows: [["\\u00e1", "A"]] } })).toEqual([["a", "a\u0301"]]);
  });

  it("ignores a missing table, a table of another shape, or one with errors", () => {
    expect(table({})).toEqual([]);
    expect(table({ search: { columns: ["from", "to"], rows: [["ng", "ŋ"]] } })).toEqual([]);
    expect(table({ search: { columns: ["typed", "matches"], rows: [["ng"]] } })).toEqual([]);
  });
});

describe("senses", () => {
  it("splits at commas outside parentheses", () => {
    expect(senses("thought, idea, opinion")).toEqual(["thought", "idea", "opinion"]);
    expect(senses("to love (romantically, exclusively)")).toEqual(["to love", "love"]);
  });

  it("drops parenthesized parts and a leading to", () => {
    expect(senses("back (body)")).toEqual(["back"]);
    expect(senses("to be late (in the day, in general)")).toEqual(["to be late", "late"]);
  });
});

describe("search", () => {
  it("returns null for an empty query", () => {
    expect(lemmas([word("a")], "  ")).toBeNull();
  });

  it("prepares only for a query that searches for something", () => {
    const keywords = searchKeywords<TestEntry>();
    const options = { folds: [], keywords, phonetic: true };
    const unprepared = () => {
      throw new Error("prepared");
    };
    expect(search(unprepared, "  ", options).entries).toBeNull();
    expect(() => search(unprepared, "a", options)).toThrow("prepared");
  });

  it("combines words with AND, in any field and any meaning", () => {
    const entries = [word("sol", "ring"), word("tak", "sol"), word("ring", "solemn offering")];
    expect(lemmas(entries, "sol ring")).toEqual(["ring", "sol"]);
  });

  it("searches the meaning prefix", () => {
    expect(lemmas([word("lem", ["transitive", "to eat"]), word("mit", "to sleep")], "transitive")).toEqual(["lem"]);
  });

  it("drops a leading * or √ for the lemma", () => {
    expect(lemmas([word("wii", "water")], "*wii")).toEqual(["wii"]);
    expect(lemmas([word("wii", "water")], "√wi")).toEqual(["wii"]);
  });

  it("applies the fold table to lemmas only", () => {
    const entries = [word("ŋa", "fish"), word("tak", "ŋa")];
    expect(lemmas(entries, "nga", NG)).toEqual(["ŋa"]);
  });

  describe("tiers", () => {
    it("puts a whole lemma first, ignoring affix hyphens and alternates", () => {
      const entries = [word("aŋak"), word("ŋaŋa"), word("-ŋa"), word("tak / ŋa")];
      expect(lemmas(entries, "ŋa")).toEqual(["-ŋa", "tak / ŋa", "ŋaŋa", "aŋak"]);
    });

    it("puts a whole sense before the start of a lemma", () => {
      const entries = [word("watak"), word("tak", "thought, wat, opinion")];
      expect(lemmas(entries, "wat")).toEqual(["tak", "watak"]);
    });

    it("ranks a whole sense, a whole word, then a word start", () => {
      const entries = [word("c", "a seaweed thing"), word("b", "the sea floor"), word("a", "sea")];
      expect(lemmas(entries, "sea")).toEqual(["a", "b", "c"]);
    });

    it("ignores a leading to for a whole sense", () => {
      const entries = [word("b", "eating place"), word("a", "to eat")];
      expect(lemmas(entries, "eat")).toEqual(["a", "b"]);
    });

    it("puts a match only inside a prefix last", () => {
      const entries = [word("lem", ["transitive", "to hit"]), word("plo", "plant")];
      expect(lemmas(entries, "an")).toEqual(["plo", "lem"]);
    });

    it("puts a whole prefix label with whole words", () => {
      const entries = [word("b", "transitively speaking"), word("a", ["transitive, humble", "to give"])];
      expect(lemmas(entries, "humble")).toEqual(["a"]);
      expect(lemmas(entries, "transitive")).toEqual(["a", "b"]);
    });

    it("puts a match without folding first within a tier", () => {
      expect(lemmas([word("àna"), word("ana")], "ana")).toEqual(["ana", "àna"]);
      expect(lemmas([word("ŋa"), word("nga")], "nga", NG)).toEqual(["nga", "ŋa"]);
    });

    it("keeps dictionary order for ties", () => {
      expect(lemmas([word("ba"), word("ca"), word("da")], "a")).toEqual(["ba", "ca", "da"]);
    });
  });

  describe("proximity", () => {
    it("puts a phrase first, then words in one field", () => {
      const entries = [word("x", "solemn", "offering"), word("y", "solemn offering"), word("z", "sol ring")];
      expect(lemmas(entries, "sol ring")).toEqual(["z", "y", "x"]);
    });

    it("reads a meaning as its prefix followed by its text", () => {
      const entries = [
        word("a", ["antipassive", "to eat"], ["transitive", "to feed"]),
        word("b", ["transitive", "to eat"]),
      ];
      expect(lemmas(entries, "transitive to eat")).toEqual(["b", "a"]);
    });

    it("outranks the tiers", () => {
      const entries = [word("big", "dog"), word("x", "a big old dog")];
      expect(lemmas(entries, "big dog")).toEqual(["x", "big"]);
    });
  });

  describe("keywords", () => {
    const entries = [
      { ...word("ŋa", ["transitive", "to eat"]), part: "V", gloss: "EAT" },
      { ...word("tak", "fish"), obsolete: true, class: "1" },
      { ...word("lem", "eat"), part: "adv.", sections: [{ title: "etymology" }], class: "2" },
      {
        ...word("mi", "sea"),
        meanings: [{ eng: "sea", sections: [{ title: "translation" }] }],
        tags: ["salty"],
      },
    ];

    it("searches one field", () => {
      expect(lemmas(entries, "lemma:a")).toEqual(["ŋa", "tak"]);
      expect(lemmas(entries, "e:eat")).toEqual(["ŋa", "lem"]);
      expect(lemmas(entries, "prefix:trans")).toEqual(["ŋa"]);
      expect(lemmas(entries, "g:eat")).toEqual(["ŋa"]);
      expect(lemmas(entries, "eng:transitive")).toEqual([]);
    });

    it("filters by part, ignoring case and a trailing dot, in dictionary order", () => {
      expect(lemmas(entries, "p:v")).toEqual(["ŋa"]);
      expect(lemmas(entries, "part:ADV")).toEqual(["lem"]);
      expect(lemmas(entries, "part:adv.")).toEqual(["lem"]);
      expect(lemmas(entries, "p:n")).toEqual(["tak", "mi"]);
    });

    it("filters by class, section and flag", () => {
      expect(lemmas(entries, "class:2")).toEqual(["lem"]);
      expect(lemmas(entries, "has:etymology")).toEqual(["lem"]);
      expect(lemmas(entries, "has:translation")).toEqual(["mi"]);
      expect(lemmas(entries, "has:prefix")).toEqual(["ŋa"]);
      expect(lemmas(entries, "-has:prefix")).toEqual(["tak", "lem", "mi"]);
      expect(lemmas(entries, "has:gloss")).toEqual(["ŋa"]);
      expect(lemmas(entries, "is:obsolete")).toEqual(["tak"]);
    });

    it("matches a generated etymology as has:etymology", () => {
      const keywords = searchKeywords(standardKeywords(entries, {}, { etymology: (e) => e.lemma === "tak" }));
      const found = search(() => prepareSearch(entries, keywords), "has:etymology", {
        folds: [],
        keywords,
        phonetic: true,
      });
      expect(found.entries?.map((e) => e.lemma)).toEqual(["tak", "lem"]);
    });

    it("registers class: only when an entry has a class", () => {
      const keywords = searchKeywords(standardKeywords([word("a")], {}));
      expect(keywords.byName.has("class")).toBe(false);
      expect(lemmas([word("class:1")], "class:1")).toEqual(["class:1"]);
    });

    it("negates value and text terms", () => {
      expect(lemmas(entries, "-is:obsolete -p:v")).toEqual(["lem", "mi"]);
      expect(lemmas(entries, 'eat -"to eat"')).toEqual(["lem"]);
      expect(lemmas(entries, "-e:eat")).toEqual(["tak", "mi"]);
    });

    it("warns about an unknown value and ignores the term", () => {
      const result = run(entries, "has:ety fish");
      expect(result.warnings).toEqual([
        { term: "has:ety", message: "has: takes etymology, usage, translation, coordinate, instead, prefix or gloss." },
      ]);
      expect(result.entries?.map((e) => e.lemma)).toEqual(["tak"]);
      expect(run(entries, "part:x").entries).toBeNull();
    });

    describe("word labels", () => {
      const groups = loadLabels([
        { name: "valency", on: "word", labels: [{ name: "transitive", abbr: "tr" }, "intransitive"] },
        { name: "part", on: "word", labels: ["x"] },
        { name: "register", on: "meaning", labels: ["poetic"] },
      ]);
      const labelled = [
        { ...word("ŋa", "to eat"), part: "V", labels: { valency: "transitive" } },
        { ...word("lo", "to flow"), part: "V", labels: { valency: "intransitive" } },
        { ...word("mi", ["poetic", "sea"]) },
      ];
      const find = (query: string) => {
        const keywords = searchKeywords(standardKeywords(labelled, {}, undefined, groups));
        return search(() => prepareSearch(labelled, keywords), query, {
          folds: [],
          keywords,
          phonetic: true,
        }).entries?.map((e) => e.lemma);
      };

      it("makes a keyword of each word group, by name or abbr", () => {
        expect(find("valency:transitive")).toEqual(["ŋa"]);
        expect(find("valency:TR")).toEqual(["ŋa"]);
        expect(find("-valency:tr")).toEqual(["lo", "mi"]);
      });

      it("leaves out a group whose name is already a keyword's, and meaning groups", () => {
        expect(find("part:v")).toEqual(["ŋa", "lo"]);
        expect(find("register:poetic")).toEqual([]);
      });

      it("takes word group names in has:", () => {
        expect(find("-has:valency")).toEqual(["mi"]);
      });

      it("searches word labels as part of each meaning's prefix", () => {
        expect(find("transitive")).toEqual(["ŋa", "lo"]);
        expect(find("prefix:intrans")).toEqual(["lo"]);
        expect(find("transitive to eat")).toEqual(["ŋa"]);
        expect(find("-has:prefix")).toEqual(["ŋa", "lo"]);
      });
    });

    it("adds a site's keywords", () => {
      const tag: SearchKeyword<TestEntry> = {
        names: ["tag"],
        kind: "text",
        description: "",
        text: (e) => e.tags ?? [],
      };
      expect(lemmas(entries, "tag:sal", [], [tag])).toEqual(["mi"]);
    });
  });

  describe("exact terms", () => {
    it("matches without folding, and ranks without the folding penalty", () => {
      const entries = [word("àna"), word("ana"), word("ána")];
      expect(lemmas(entries, "!ana")).toEqual(["ana"]);
      expect(lemmas(entries, "!á")).toEqual(["ána"]);
    });

    it("matches a phrase", () => {
      expect(lemmas([word("a", "to be big"), word("b", "to big be")], '"to be"')).toEqual(["a"]);
    });
  });

  describe("transcriptions", () => {
    const entries = [
      { ...word("séstel"), phonemic: "ˈses.tel", phonetic: "ˈse.ɕel" },
      { ...word("wìde"), phonemic: "wi˥˩.te˥", phonetic: "y˥˩.tɤ˥" },
    ];

    it("skips stress, syllable breaks and tone letters unless they're typed", () => {
      expect(lemmas(entries, "/sestel/")).toEqual(["séstel"]);
      expect(lemmas(entries, "/wite/")).toEqual(["wìde"]);
      expect(lemmas(entries, "/s.t/")).toEqual(["séstel"]);
      expect(lemmas(entries, "/ses.tel/")).toEqual(["séstel"]);
      expect(lemmas(entries, "/se.s/")).toEqual([]);
    });

    it("doesn't skip in an exact value", () => {
      expect(lemmas(entries, "!/sestel/")).toEqual([]);
      expect(lemmas(entries, "!/ses.tel/")).toEqual(["séstel"]);
    });

    it("searches the phonetic transcription with brackets", () => {
      expect(lemmas(entries, "[ɕ]")).toEqual(["séstel"]);
      expect(lemmas(entries, "/ɕ/")).toEqual([]);
    });

    it("ignores brackets with a warning when the language has no phonetic transcription", () => {
      const result = run(entries, "[ɕ] séstel", [], [], false);
      expect(result.warnings).toEqual([
        { term: "[ɕ]", message: "this language has no phonetic transcription; use /…/." },
      ]);
      expect(result.entries?.map((e) => e.lemma)).toEqual(["séstel"]);
    });

    it("applies the fold table", () => {
      expect(matches("ng", "ˈŋa", { folds: NG, skip: true })).toBe(true);
    });
  });
});
