import { describe, expect, it } from "vitest";

import {
  addWord,
  GlossToken,
  joinTokens,
  moveToken,
  removeToken,
  setToken,
  splitTokens,
  WordToken,
  wordToken,
} from "../src/site/glossTokens";

const tokens = (source: string, gloss: string) => splitTokens(source, gloss);
const lines = (t: GlossToken[]) => {
  const { source, gloss } = joinTokens(t);
  return [source, gloss];
};
const word = (source: string, gloss: string, suffix = false): WordToken => ({ source, gloss, suffix });

describe("splitTokens", () => {
  it("pairs the lines' words", () => {
    expect(tokens("a b", "x y")).toEqual([
      { source: "a", gloss: "x" },
      { source: "b", gloss: "y" },
    ]);
  });

  it("leaves the missing half of an uneven pair undefined", () => {
    expect(tokens("a b", "x")).toEqual([
      { source: "a", gloss: "x" },
      { source: "b", gloss: undefined },
    ]);
  });

  it("reads empty lines as no tokens, and a double space as an empty token", () => {
    expect(tokens("", "")).toEqual([]);
    expect(tokens("a  b", "x  y")[1]).toEqual({ source: "", gloss: "" });
  });
});

describe("joinTokens", () => {
  it("joins any lines back exactly", () => {
    for (const [source, gloss] of [
      ["", ""],
      ["a b c", "x y"],
      ["a  b", ""],
      [" a ", "x"],
      ["a b ", "x y z"],
    ]) {
      expect(lines(tokens(source, gloss))).toEqual([source, gloss]);
    }
  });

  it("writes a missing half inside the line as empty", () => {
    const moved = moveToken(tokens("a b c", "x y"), 2, -1).tokens;
    expect(lines(moved)).toEqual(["a c b", "x  y"]);
  });
});

describe("wordToken", () => {
  const entry = { hash: "h", lemma: "ab cd", meanings: [{ eng: "to go away" }] };

  it("joins the lemma with _ and glosses it from the first meaning", () => {
    expect(wordToken(entry, undefined)).toEqual(word("ab_cd", "go_away"));
  });

  it("prefers the word's gloss", () => {
    expect(wordToken({ ...entry, gloss: "GO" }, undefined)).toEqual(word("ab_cd", "GO"));
  });

  it("stars the word being edited", () => {
    expect(wordToken(entry, "h").source).toBe("*ab_cd");
  });

  it("marks a suffix", () => {
    expect(wordToken({ ...entry, lemma: "-ak", gloss: "PL" }, undefined)).toEqual(word("-ak", "-PL", true));
  });

  it("glosses a word without meanings as ?", () => {
    expect(wordToken({ ...entry, meanings: [] }, undefined).gloss).toBe("?");
  });
});

describe("addWord", () => {
  const ab = tokens("a b", "x y");

  it("appends with no cursor", () => {
    const { tokens: t, cursor } = addWord(ab, null, word("c", "z"));
    expect(lines(t)).toEqual(["a b c", "x y z"]);
    expect(cursor).toBe(2);
  });

  it("drops trailing empty tokens when appending", () => {
    expect(lines(addWord(tokens("a b ", "x y "), null, word("c", "z")).tokens)).toEqual(["a b c", "x y z"]);
  });

  it("keeps an empty token the cursor is on", () => {
    expect(lines(addWord(tokens("a b ", "x y "), 2, word("c", "z")).tokens)).toEqual(["a b  c", "x y  z"]);
  });

  it("inserts after the current token", () => {
    const { tokens: t, cursor } = addWord(ab, 0, word("c", "z"));
    expect(lines(t)).toEqual(["a c b", "x z y"]);
    expect(cursor).toBe(1);
  });

  it("keeps words added at the start in order", () => {
    const first = addWord(ab, "start", word("c", "z"));
    const second = addWord(first.tokens, first.cursor, word("d", "w"));
    expect(lines(second.tokens)).toEqual(["c d a b", "z w x y"]);
    expect(second.cursor).toBe(1);
  });

  it("adds the first word to empty lines", () => {
    expect(lines(addWord([], null, word("c", "z")).tokens)).toEqual(["c", "z"]);
    expect(lines(addWord([], "start", word("c", "z")).tokens)).toEqual(["c", "z"]);
  });

  it("aligns a word appended to uneven lines", () => {
    expect(lines(addWord(tokens("a b", "x"), null, word("c", "z")).tokens)).toEqual(["a b c", "x  z"]);
  });

  describe("a suffix", () => {
    const suffix = word("-ak", "-PL", true);

    it("joins the last token with no cursor", () => {
      const { tokens: t, cursor } = addWord(ab, null, suffix);
      expect(lines(t)).toEqual(["a b-ak", "x y-PL"]);
      expect(cursor).toBe(1);
    });

    it("joins the current token", () => {
      expect(lines(addWord(ab, 0, suffix).tokens)).toEqual(["a-ak b", "x-PL y"]);
    });

    it("joins the first token from the start slot", () => {
      expect(lines(addWord(ab, "start", suffix).tokens)).toEqual(["a-ak b", "x-PL y"]);
    });

    it("joins a missing half", () => {
      expect(lines(addWord(tokens("a b", "x"), null, suffix).tokens)).toEqual(["a b-ak", "x -PL"]);
    });

    it("stands alone in empty lines", () => {
      const { tokens: t, cursor } = addWord([], null, suffix);
      expect(lines(t)).toEqual(["-ak", "-PL"]);
      expect(cursor).toBe(0);
    });
  });
});

describe("removeToken", () => {
  const abc = tokens("a b c", "x y z");

  it("makes the token before current", () => {
    const { tokens: t, cursor } = removeToken(abc, 2);
    expect(lines(t)).toEqual(["a b", "x y"]);
    expect(cursor).toBe(1);
  });

  it("makes the start slot current after removing the first", () => {
    const { tokens: t, cursor } = removeToken(abc, 0);
    expect(lines(t)).toEqual(["b c", "y z"]);
    expect(cursor).toBe("start");
  });
});

describe("moveToken", () => {
  const abc = tokens("a b c", "x y z");

  it("swaps with a neighbour and stays current", () => {
    expect(moveToken(abc, 1, 1)).toEqual({ tokens: tokens("a c b", "x z y"), cursor: 2 });
    expect(moveToken(abc, 1, -1)).toEqual({ tokens: tokens("b a c", "y x z"), cursor: 0 });
  });

  it("does nothing at the ends", () => {
    expect(moveToken(abc, 0, -1)).toEqual({ tokens: abc, cursor: 0 });
    expect(moveToken(abc, 2, 1)).toEqual({ tokens: abc, cursor: 2 });
  });
});

describe("setToken", () => {
  it("sets one half, with spaces as _", () => {
    expect(lines(setToken(tokens("a b", "x y"), 1, "gloss", "go away"))).toEqual(["a b", "x go_away"]);
  });

  it("writes an emptied token as a double space", () => {
    const emptied = setToken(setToken(tokens("a b c", "x y z"), 1, "source", ""), 1, "gloss", "");
    expect(lines(emptied)).toEqual(["a  c", "x  z"]);
    expect(splitTokens("a  c", "x  z")).toEqual(emptied);
  });
});
