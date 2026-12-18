import { describe, expect, it } from "vitest";

import { AnyApiWord } from "../src/apiTypes";
import { conversionIndex } from "../src/site/conversions";
import { Descent } from "../src/site/languages";
import {
  ancestorLinks,
  ancestryOf,
  checkDescent,
  descendancyOf,
  descentKeyword,
  descentState,
  findAncestors,
  findDescendants,
  hasOrigin,
  inheritance,
  inheritedKeyword,
} from "../src/site/lineage";
import { AnyEntry } from "../src/site/types";

function word(hash: string, fields: Record<string, unknown> = {}) {
  const stored = { hash, lemma: hash, part: "N", meanings: [], sections: [], ...fields } as unknown as AnyApiWord;
  return { hash, stored };
}

const DESCENT: readonly Descent[] = [
  { ancestor: "proto-fengrim", descendant: "fengrim", predict: "romanize" },
  { ancestor: "fengrim", descendant: "solerian", predict: "solerian" },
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

describe("descentState", () => {
  it("tells the four states apart", () => {
    expect(descentState(word("a").stored, "fengrim")).toBe("unknown");
    expect(descentState(word("a", { descendants: {} }).stored, "fengrim")).toBe("unknown");
    expect(descentState(word("a", { descendants: { fengrim: null } }).stored, "fengrim")).toBe("none");
    expect(descentState(word("a", { descendants: { fengrim: { word: "x" } } }).stored, "fengrim")).toBe("linked");
    const irregular = word("a", { descendants: { fengrim: { word: "x", expected: "tji" } } });
    expect(descentState(irregular.stored, "fengrim")).toBe("irregular");
  });

  it("reads only the given language", () => {
    expect(descentState(word("a", { descendants: { fengrim: null } }).stored, "solerian")).toBe("unknown");
  });
});

describe("descentKeyword", () => {
  const keyword = descentKeyword("fengrim");
  const words = [
    word("u"),
    word("n", { descendants: { fengrim: null } }),
    word("l", { descendants: { fengrim: { word: "x" } } }),
    word("i", { descendants: { fengrim: { word: "x", expected: "tji" } } }),
  ];

  it("is named after the descendant and matches each state, linked including irregular", () => {
    expect(keyword.names).toEqual(["fengrim"]);
    if (keyword.kind !== "value") throw new Error("not a value keyword");
    const matching = (value: string) => words.filter(keyword.values[value]).map((w) => w.hash);
    expect(matching("linked")).toEqual(["l", "i"]);
    expect(matching("irregular")).toEqual(["i"]);
    expect(matching("none")).toEqual(["n"]);
    expect(matching("unknown")).toEqual(["u"]);
  });
});

describe("checkDescent", () => {
  const regular = { word: "x" };
  const irregular = { word: "x", expected: "tji" };

  it("compares a regular link with the prediction", () => {
    expect(checkDescent(regular, "tji", "tji")).toBe("regular");
    expect(checkDescent(regular, "tji", "tjī")).toBe("mismatch");
  });

  it("compares an irregular link with the prediction it was marked with", () => {
    expect(checkDescent(irregular, "tji", "tjī")).toBe("irregular");
    expect(checkDescent(irregular, "tjī", "tjī")).toBe("outdated");
    expect(checkDescent(irregular, "tja", "tjī")).toBe("moved");
  });

  it("ignores hyphens", () => {
    expect(checkDescent(regular, "foo", "-foo")).toBe("regular");
    expect(checkDescent({ word: "x", expected: "foo" }, "-fo-o", "-fōo")).toBe("irregular");
  });
});

describe("findAncestors", () => {
  const link = (hash: string | null) => ({ descendants: { fengrim: hash === null ? null : { word: hash } } });
  const ancestors = [word("a", link("x")), word("b", link(null)), word("c"), word("d", link("x"))];

  it("finds every ancestor linked to the entry", () => {
    expect(findAncestors(word("x"), ancestors, "fengrim").map((a) => a.hash)).toEqual(["a", "d"]);
  });

  it("finds nothing for an unlinked entry", () => {
    expect(findAncestors(word("y"), ancestors, "fengrim")).toEqual([]);
  });

  it("reads only the given language", () => {
    expect(findAncestors(word("x"), ancestors, "solerian")).toEqual([]);
  });
});

describe("findDescendants", () => {
  const descendants = [word("x"), word("y")];
  const linked = (fengrim: unknown) => word("a", { descendants: { fengrim } });

  it("finds the linked descendant", () => {
    expect(findDescendants(linked({ word: "y" }), descendants, "fengrim").map((d) => d.hash)).toEqual(["y"]);
    expect(findDescendants(linked({ word: "y", expected: "z" }), descendants, "fengrim").map((d) => d.hash)).toEqual([
      "y",
    ]);
  });

  it("finds nothing for none, unknown or an unknown hash", () => {
    expect(findDescendants(linked(null), descendants, "fengrim")).toEqual([]);
    expect(findDescendants(word("a"), descendants, "fengrim")).toEqual([]);
    expect(findDescendants(linked({ word: "z" }), descendants, "fengrim")).toEqual([]);
  });
});

describe("inheritance", () => {
  const link = (hash: string) => ({ descendants: { fengrim: { word: hash } } });
  const related = new Map([
    ["proto-fengrim" as const, { entries: [word("a", link("x")), word("b", { descendants: { fengrim: null } })] }],
    ["solerian" as const, null],
  ]);
  const linked = ancestorLinks("fengrim", related, DESCENT);
  const root = word("r", { inherited: false });

  it("collects the words the ancestors link", () => {
    expect([...linked]).toEqual(["x"]);
    expect(ancestorLinks("proto-fengrim", related, DESCENT).size).toBe(0);
  });

  it("is linked through any entry of the group, and not inherited through its root", () => {
    expect(inheritance([word("y"), word("x")], linked)).toEqual({ linked: true, notInherited: false });
    expect(inheritance([root, word("y")], linked)).toEqual({ linked: false, notInherited: true });
    expect(inheritance([word("y"), word("z", { inherited: false })], linked)).toEqual({
      linked: false,
      notInherited: false,
    });
  });

  it("counts a collocation as not inherited", () => {
    const collocation = word("c", { members: [{ word: "x", meaning: "m" }] });
    expect(inheritance([collocation], linked)).toEqual({ linked: false, notInherited: true });
    expect(inheritance([word("e", { members: [] })], linked)).toEqual({ linked: false, notInherited: false });
  });

  it("matches a contradiction as both yes and no", () => {
    const keyword = inheritedKeyword((group: ReturnType<typeof word>[]) => inheritance(group, linked));
    if (keyword.kind !== "value") throw new Error("not a value keyword");
    const groups = { linked: [word("x")], not: [root], both: [word("x", { inherited: false })], neither: [word("y")] };
    const matching = (value: string) =>
      Object.entries(groups)
        .filter(([, g]) => keyword.values[value](g))
        .map(([k]) => k);
    expect(matching("yes")).toEqual(["linked", "both"]);
    expect(matching("no")).toEqual(["not", "both"]);
    expect(matching("unknown")).toEqual(["neither"]);
  });
});

describe("hasOrigin", () => {
  const entry = (hash: string, fields: Record<string, unknown> = {}) =>
    ({ ...word(hash, fields), lemma: "kee" }) as unknown as AnyEntry;
  const root = entry("root");
  const converted = entry("converted", { convertedFrom: "root" });
  const alone = entry("alone");
  const conversions = conversionIndex([root, converted, alone]);
  const origin = (e: AnyEntry, linked: string[]) => hasOrigin(e, conversions, new Set(linked));

  it("is generated for a converted entry", () => {
    expect(origin(converted, [])).toBe(true);
  });

  it("is generated for a root whose group an ancestor links", () => {
    expect(origin(root, ["converted"])).toBe(true);
    expect(origin(root, [])).toBe(false);
    expect(origin(alone, ["root"])).toBe(false);
  });
});
