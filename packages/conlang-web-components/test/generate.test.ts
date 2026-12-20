import { describe, expect, it } from "vitest";

import { GenerationInstance } from "../src/lang/generation";
import { ATTEMPTS_PER_WORD, generateBatch, generatedSample, readHistory, tally } from "../src/site/generate";

const sequence = (words: readonly string[]) => {
  let i = 0;
  return () => words[i++ % words.length];
};

const describeWord = (raw: string) => ({ lemma: raw.toUpperCase(), valid: !raw.includes("x") });

describe("generateBatch", () => {
  it("keeps valid words apart from rejected ones, in generation order", () => {
    const next = sequence(["ka", "xa", "mi", "ox", "tu"]);
    const batch = generateBatch({ count: 3, next, describe: describeWord, seen: new Set() });
    expect(batch).toEqual({ words: ["ka", "mi", "tu"], rejected: ["xa", "ox"] });
  });

  it("skips lemmas seen before or already in the batch, valid or not", () => {
    const next = sequence(["ka", "xa", "ka", "xa", "mi", "ta"]);
    const batch = generateBatch({ count: 2, next, describe: describeWord, seen: new Set(["MI"]) });
    expect(batch).toEqual({ words: ["ka", "ta"], rejected: ["xa"] });
  });

  it("gives up after a number of attempts per word", () => {
    let calls = 0;
    const next = () => {
      calls++;
      return "ka";
    };
    const batch = generateBatch({ count: 3, next, describe: describeWord, seen: new Set() });
    expect(batch).toEqual({ words: ["ka"], rejected: [] });
    expect(calls).toBe(3 * ATTEMPTS_PER_WORD);
  });
});

describe("tally", () => {
  it("counts each message, the most frequent first, ties in order of first occurrence", () => {
    expect(tally(["b", "a", "c", "a", "c", "c"])).toEqual([
      ["c", 3],
      ["a", 2],
      ["b", 1],
    ]);
  });
});

describe("readHistory", () => {
  const batch = { id: 1, syllables: 2, part: "", words: ["ka"], rejected: [] };

  it("reads stored batches", () => {
    expect(readHistory(JSON.stringify([batch]))).toEqual([batch]);
  });

  it("drops a missing, unparsable or malformed history", () => {
    expect(readHistory(null)).toEqual([]);
    expect(readHistory("{")).toEqual([]);
    expect(readHistory(JSON.stringify({ batch }))).toEqual([]);
    expect(readHistory(JSON.stringify([{ ...batch, words: [1] }]))).toEqual([]);
  });
});

describe("generatedSample", () => {
  it("makes distinct words", () => {
    const generation = new GenerationInstance({
      structure: ["onset", "vowel"],
      parts: { onset: ["C"], vowel: ["V"] },
      groups: { C: ["k", "t"], V: ["a", "i"] },
    });
    const sample = generatedSample(generation, 10);
    expect(new Set(sample).size).toBe(sample.length);
    expect(sample.length).toBeGreaterThan(4);
  });
});
