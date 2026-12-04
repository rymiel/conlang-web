import { describe, expect, it } from "vitest";

import { hasLetter, phraseConvert, phraseWords, sentenceConvert, sentencePhrases } from "../src/lang/word";

const upper = (word: string) => word.toUpperCase();
const tagged = (word: string) => `${word}˥`;

describe("hasLetter", () => {
  it.each([
    ["a", true],
    ["ʔ", true],
    ["ɨ", true],
    ["/", false],
    ["~", false],
    ["∅", false],
    ["", false],
  ])("%j is %j", (word, expected) => {
    expect(hasLetter(word)).toBe(expected);
  });
});

describe("phraseWords", () => {
  it("splits at spaces and underscores", () => {
    expect(phraseWords("lem mǐt_ka")).toEqual(["lem", "mǐt", "ka"]);
  });

  it("drops empty words", () => {
    expect(phraseWords("  a   b  ")).toEqual(["a", "b"]);
    expect(phraseWords("a _ b")).toEqual(["a", "b"]);
    expect(phraseWords("")).toEqual([]);
    expect(phraseWords(" ")).toEqual([]);
  });

  it("removes affix hyphens from every word", () => {
    expect(phraseWords("-rygà / -ygà")).toEqual(["rygà", "/", "ygà"]);
    expect(phraseWords("fyn- / fy-")).toEqual(["fyn", "/", "fy"]);
    expect(phraseWords("-ka-")).toEqual(["ka"]);
    expect(phraseWords("--ka")).toEqual(["ka"]);
  });

  it("keeps hyphens inside a word", () => {
    expect(phraseWords("niits-hɔɔʔ")).toEqual(["niits-hɔɔʔ"]);
    expect(phraseWords("-i-jes-")).toEqual(["i-jes"]);
  });

  it("drops a word that is only hyphens", () => {
    expect(phraseWords("a - b")).toEqual(["a", "b"]);
  });
});

describe("phraseConvert", () => {
  it("converts each word", () => {
    expect(phraseConvert("-ab cd-", upper)).toEqual(["AB", "CD"]);
  });
});

describe("sentencePhrases", () => {
  it("splits a sentence into phrases of words, leaving out empty ones", () => {
    expect(sentencePhrases("-ab cd_ef, gh. ")).toEqual([["ab", "cd", "ef"], ["gh"]]);
    expect(sentencePhrases(", .")).toEqual([]);
  });
});

describe("sentenceConvert", () => {
  it("joins words with spaces", () => {
    expect(sentenceConvert("ab cd", upper)).toBe("AB CD");
  });

  it("joins phrases with a minor prosodic break", () => {
    expect(sentenceConvert("ab, cd? ef! gh", upper)).toBe("AB | CD | EF | GH");
  });

  it("never converts an empty word", () => {
    expect(sentenceConvert("ab, cd", tagged)).toBe("ab˥ | cd˥");
    expect(sentenceConvert("ab.", tagged)).toBe("ab˥");
    expect(sentenceConvert("", tagged)).toBe("");
  });

  it("keeps words with no letters as they are", () => {
    expect(sentenceConvert("ab / cd", tagged)).toBe("ab˥ / cd˥");
    expect(sentenceConvert("~", tagged)).toBe("~");
  });

  it("removes affix hyphens from every word", () => {
    expect(sentenceConvert("-ab / -cd", upper)).toBe("AB / CD");
  });
});
