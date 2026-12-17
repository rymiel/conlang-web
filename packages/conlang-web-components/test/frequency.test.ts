import { describe, expect, it } from "vitest";

import { brokenStick, corpusWords, mergeCounts, rankRows, shapeDistance } from "../src/site/frequency";

describe("brokenStick", () => {
  it("sums to 1", () => {
    for (const n of [1, 2, 7, 23]) {
      expect(brokenStick(n).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    }
  });

  it("follows the harmonic tail", () => {
    const [first, second, third] = brokenStick(3);
    expect(first).toBeCloseTo((1 + 1 / 2 + 1 / 3) / 3);
    expect(second).toBeCloseTo((1 / 2 + 1 / 3) / 3);
    expect(third).toBeCloseTo(1 / 3 / 3);
  });

  it("is empty for no values", () => {
    expect(brokenStick(0)).toEqual([]);
  });
});

describe("rankRows", () => {
  it("sorts by count, then by value", () => {
    const rows = rankRows(
      new Map([
        ["t", 2],
        ["k", 5],
        ["p", 2],
      ]),
    );
    expect(rows.map((r) => r.value)).toEqual(["k", "p", "t"]);
    expect(rows[0].observed).toBeCloseTo(5 / 9);
    expect(rows.map((r) => r.expected)).toEqual(brokenStick(3));
  });
});

describe("shapeDistance", () => {
  it("is 0 for a perfect fit", () => {
    const expected = brokenStick(4);
    const total = 1000;
    const counts = new Map(expected.map((e, i) => [String(i), e * total]));
    expect(shapeDistance(rankRows(counts))).toBeCloseTo(0);
  });

  it("measures the shares that differ", () => {
    const rows = rankRows(
      new Map([
        ["a", 1],
        ["b", 1],
      ]),
    );
    // expected 0.75 and 0.25, observed 0.5 and 0.5
    expect(shapeDistance(rows)).toBeCloseTo(0.25);
  });
});

describe("corpusWords", () => {
  it("splits compounds, clitics, multi-word tokens and infixes", () => {
    expect(corpusWords("*nì-hāt wá_tjī lem<sāp>_mǐt x=y")).toEqual([
      "nì",
      "hāt",
      "wá",
      "tjī",
      "lem",
      "sāp",
      "mǐt",
      "x",
      "y",
    ]);
  });

  it("drops punctuation, quotes and the null marker", () => {
    expect(corpusWords("“Sèelěnis, ∅ (tjī)?”")).toEqual(["sèelěnis", "tjī"]);
  });
});

describe("mergeCounts", () => {
  it("adds the counts of a value in several parts", () => {
    const initial = new Map([
      ["t", 3],
      ["k", 1],
    ]);
    const final = new Map([
      ["t", 2],
      ["n", 4],
    ]);
    expect(mergeCounts([initial, final])).toEqual(
      new Map([
        ["t", 5],
        ["k", 1],
        ["n", 4],
      ]),
    );
  });
});
