import { describe, expect, it } from "vitest";

import { coalesceInterlinearData } from "../src/components/interlinear";
import { sentencePhrases } from "../src/lang/word";
import { corpusWords } from "../src/site/frequency";
import { exampleTokens, markSource } from "../src/site/usages";

// Each mark on its own and in a run, before, between and after the words.
const LINES = [..."“”()[],.?!:;"].map((p) => `${p}ab ${p}${p}cd${p} ef${p}${p}`);

describe.each(LINES)("the punctuation of %j", (line) => {
  it("is dropped from the interlinear's reverse links", () => {
    const { srcWords } = coalesceInterlinearData([line, "", ""]);
    expect(srcWords.filter((w) => !w.ws && w.text !== "").map((w) => w.text)).toEqual(["ab", "cd", "ef"]);
  });

  it("is dropped from the usages index", () => {
    expect(exampleTokens(line).map((t) => t.words)).toEqual([["ab"], ["cd"], ["ef"]]);
  });

  it("is dropped from the corpus", () => {
    expect(corpusWords(line)).toEqual(["ab", "cd", "ef"]);
  });

  it("is dropped from the transcriptions", () => {
    expect(sentencePhrases(line).flat()).toEqual(["ab", "cd", "ef"]);
  });
});

describe("markSource", () => {
  it("highlights a word after its opening punctuation", () => {
    expect(markSource("“(ab cd", new Set([0]))).toBe("“(*ab cd");
  });
});
