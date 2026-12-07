import { describe, expect, it } from "vitest";

import {
  formatWordLink,
  hideEscapes,
  linkAt,
  linkMeaning,
  parseWordLinks,
  shortMeaning,
  showEscapes,
  WORD_LINK,
} from "../src/site/links";

describe("parseWordLinks", () => {
  it("finds plain, labelled and prefixed links", () => {
    expect(parseWordLinks("From [a] + [b(-ex)] and [proto-fengrim:c]")).toEqual([
      { language: undefined, hash: "a", meaning: undefined, bare: false, label: undefined },
      { language: undefined, hash: "b", meaning: undefined, bare: false, label: "-ex" },
      { language: "proto-fengrim", hash: "c", meaning: undefined, bare: false, label: undefined },
    ]);
  });

  it("reads a meaning hash or a bang before the label", () => {
    expect(parseWordLinks("[a#m-1_x(lab)] [fengrim:b!] [c!(-er)]")).toEqual([
      { language: undefined, hash: "a", meaning: "m-1_x", bare: false, label: "lab" },
      { language: "fengrim", hash: "b", meaning: undefined, bare: true, label: undefined },
      { language: undefined, hash: "c", meaning: undefined, bare: true, label: "-er" },
    ]);
  });

  it("doesn't take both, or either after the label", () => {
    expect(parseWordLinks("[a#m!] [b!#m] [c(x)!] [d(x)#m]")).toEqual([]);
  });

  it("skips escaped brackets", () => {
    expect(parseWordLinks("not \\[a] but [b]").map((l) => l.hash)).toEqual(["b"]);
  });
});

describe("hideEscapes", () => {
  it("hides escaped links from WORD_LINK and puts them back", () => {
    const hidden = hideEscapes("\\[a] [b] \\[c(x)]");
    expect([...hidden.matchAll(WORD_LINK)].map((m) => m[2])).toEqual(["b"]);
    expect(showEscapes(hidden)).toBe("[a] [b] [c(x)]");
    expect(showEscapes(hidden, "\\[")).toBe("\\[a] [b] \\[c(x)]");
  });
});

describe("shortMeaning", () => {
  it("drops one trailing parenthetical", () => {
    expect(shortMeaning("to know (something)")).toBe("to know");
    expect(shortMeaning("for (the purpose, sake, benefit of)")).toBe("for");
    expect(shortMeaning("to x (a) (b)")).toBe("to x (a)");
  });

  it("keeps other parentheses, and a meaning that's only a parenthetical", () => {
    expect(shortMeaning("(river)bed")).toBe("(river)bed");
    expect(shortMeaning("to (have to) endure")).toBe("to (have to) endure");
    expect(shortMeaning("(something)")).toBe("(something)");
  });
});

describe("linkMeaning", () => {
  const meanings = [
    { hash: "m1", eng: "blood (outside the body)" },
    { hash: "m2", eng: "wound" },
  ];
  const link = (meaning?: string, bare = false) => ({ meaning, bare });

  it("shows the first meaning by default", () => {
    expect(linkMeaning(link(), meanings)).toBe("blood");
  });

  it("shows a picked meaning, or null for an unknown one", () => {
    expect(linkMeaning(link("m2"), meanings)).toBe("wound");
    expect(linkMeaning(link("m3"), meanings)).toBeNull();
  });

  it("shows nothing for a bang or a word without meanings", () => {
    expect(linkMeaning(link(undefined, true), meanings)).toBeUndefined();
    expect(linkMeaning(link(), [])).toBeUndefined();
  });
});

describe("formatWordLink", () => {
  it("writes back what it read", () => {
    const text = "[a] [b(-ex)] [proto-fengrim:c#m1] [d!(x)] [fengrim:e!]";
    expect(parseWordLinks(text).map(formatWordLink).join(" ")).toBe(text);
  });
});

describe("linkAt", () => {
  const text = "From [a] + [b#m(-ex)].";

  it("finds the link around the caret, or right after it", () => {
    expect(linkAt(text, 6)).toEqual({ start: 5, end: 8, link: expect.objectContaining({ hash: "a" }) });
    expect(linkAt(text, 8)?.link.hash).toBe("a");
    expect(linkAt(text, 21)).toMatchObject({ start: 11, end: 21, link: { hash: "b", meaning: "m", label: "-ex" } });
  });

  it("doesn't count a caret before the link", () => {
    expect(linkAt(text, 5)).toBeUndefined();
    expect(linkAt(text, 10)).toBeUndefined();
  });

  it("takes a selection only within one link", () => {
    expect(linkAt(text, 6, 8)?.link.hash).toBe("a");
    expect(linkAt(text, 6, 12)).toBeUndefined();
  });

  it("skips escaped brackets and keeps the offsets after them", () => {
    expect(linkAt("\\[a] [b]", 4)).toBeUndefined();
    expect(linkAt("\\[a] [b]", 8)).toMatchObject({ start: 5, end: 8, link: { hash: "b" } });
  });
});
