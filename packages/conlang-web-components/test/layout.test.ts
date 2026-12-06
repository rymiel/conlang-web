import { describe, expect, it } from "vitest";

import {
  canMoveSection,
  Layout,
  layoutOf,
  moveMeaning,
  moveSection,
  SummaryWord,
  textSummary,
} from "../src/site/layout";

const base: Layout = {
  meanings: [
    { hash: "m1", sections: ["a", "b"] },
    { hash: "m2", sections: [] },
    { hash: "m3", sections: ["c"] },
  ],
  sections: ["d", "e"],
};

/** The outline as one line per record, with the word's sections after `|`. */
function outline(layout: Layout): string {
  return [...layout.meanings.map((m) => [m.hash, ...m.sections].join(" ")), "|", ...layout.sections].join(" ");
}

describe("layoutOf", () => {
  it("takes the hashes in order", () => {
    const entry = {
      hash: "w",
      meanings: [{ hash: "m1", sections: [{ hash: "a" }] }],
      sections: [{ hash: "d" }, { hash: "e" }],
    };
    expect(layoutOf(entry)).toEqual({ meanings: [{ hash: "m1", sections: ["a"] }], sections: ["d", "e"] });
  });
});

describe("moveMeaning", () => {
  it("swaps with its neighbour, sections and all", () => {
    expect(outline(moveMeaning(base, "m1", 1))).toBe("m2 m1 a b m3 c | d e");
    expect(outline(moveMeaning(base, "m3", -1))).toBe("m1 a b m3 c m2 | d e");
  });

  it("stays at either end", () => {
    expect(moveMeaning(base, "m1", -1)).toBe(base);
    expect(moveMeaning(base, "m3", 1)).toBe(base);
    expect(moveMeaning(base, "nope", 1)).toBe(base);
  });

  it("doesn't change the original", () => {
    moveMeaning(base, "m1", 1);
    expect(outline(base)).toBe("m1 a b m2 m3 c | d e");
  });
});

describe("moveSection", () => {
  it("swaps within its list", () => {
    expect(outline(moveSection(base, "a", 1))).toBe("m1 b a m2 m3 c | d e");
    expect(outline(moveSection(base, "e", -1))).toBe("m1 a b m2 m3 c | e d");
  });

  it("passes a meaning's line into that meaning, at the near end", () => {
    expect(outline(moveSection(base, "b", 1))).toBe("m1 a m2 b m3 c | d e");
    expect(outline(moveSection(base, "c", -1))).toBe("m1 a b m2 c m3 | d e");
  });

  it("steps through an empty meaning one line at a time", () => {
    let layout = moveSection(base, "b", 1);
    expect(outline(layout)).toBe("m1 a m2 b m3 c | d e");
    layout = moveSection(layout, "b", 1);
    expect(outline(layout)).toBe("m1 a m2 m3 b c | d e");
    layout = moveSection(layout, "b", 1);
    expect(outline(layout)).toBe("m1 a m2 m3 c b | d e");
  });

  it("moves between the last meaning and the word's sections", () => {
    expect(outline(moveSection(base, "c", 1))).toBe("m1 a b m2 m3 | c d e");
    expect(outline(moveSection(base, "d", -1))).toBe("m1 a b m2 m3 c d | e");
  });

  it("stays at either end of the outline", () => {
    expect(moveSection(base, "a", -1)).toBe(base);
    expect(moveSection(base, "e", 1)).toBe(base);
    expect(moveSection(base, "nope", 1)).toBe(base);
    expect(canMoveSection(base, "a", -1)).toBe(false);
    expect(canMoveSection(base, "a", 1)).toBe(true);
  });

  it("moves the word's sections among themselves when there are no meanings", () => {
    const layout: Layout = { meanings: [], sections: ["d", "e"] };
    expect(outline(moveSection(layout, "d", 1))).toBe("| e d");
    expect(moveSection(layout, "d", -1)).toBe(layout);
  });

  it("keeps every section exactly once", () => {
    let layout = base;
    const moves: [string, -1 | 1][] = [
      ["a", 1],
      ["a", 1],
      ["a", 1],
      ["e", -1],
      ["e", -1],
      ["e", -1],
      ["c", 1],
      ["b", -1],
    ];
    for (const [hash, dir] of moves) layout = moveSection(layout, hash, dir);
    const all = [...layout.meanings.flatMap((m) => m.sections), ...layout.sections];
    expect([...all].sort()).toEqual(["a", "b", "c", "d", "e"]);
    expect(layout.meanings.map((m) => m.hash)).toEqual(["m1", "m2", "m3"]);
  });

  it("is undone by the opposite move", () => {
    for (const hash of ["a", "b", "c", "d", "e"]) {
      for (const dir of [-1, 1] as const) {
        const moved = moveSection(base, hash, dir);
        if (moved !== base) expect(moveSection(moved, hash, -dir as -1 | 1)).toEqual(base);
      }
    }
  });
});

describe("textSummary", () => {
  const words: Record<string, SummaryWord> = {
    abc: {
      lemma: "wii",
      meanings: [
        { hash: "m1", eng: "water (fresh)" },
        { hash: "m2", eng: "rain" },
      ],
    },
    bare: { lemma: "-í", meanings: [] },
  };
  const word = (hash: string) => words[hash];

  it("takes a text section's first non-empty line", () => {
    expect(textSummary("\n  \nFirst line.\nSecond.", word)).toBe("First line.");
  });

  it("replaces word links with their labels or the word, and their meaning", () => {
    expect(textSummary("From [abc] and [xyz(other)].", word)).toBe("From wii (“water”) and other.");
    expect(textSummary("From [abc#m2(wi)] + [abc!] + [bare]", word)).toBe("From wi (“rain”) + wii + -í");
  });

  it("keeps links it can't name, and escaped brackets", () => {
    expect(textSummary("From [proto-fengrim:abc] [zzz] [abc#zzz] \\[abc]", word)).toBe(
      "From [proto-fengrim:abc] [zzz] [abc#zzz] [abc]",
    );
  });
});
