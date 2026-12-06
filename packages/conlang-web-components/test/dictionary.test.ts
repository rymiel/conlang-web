import { describe, expect, it } from "vitest";

import { entrySort } from "../src/dictionary";

const PARTS = { V: "Verb", N: "Noun", "adv.": "Adverb" };

const entry = (part: string, eng: readonly string[] = ["x"], obsolete?: boolean) => ({
  part,
  obsolete,
  meanings: eng.map((e) => ({ eng: e })),
});

const order = (entries: ReturnType<typeof entry>[]) =>
  [...entries].sort(entrySort(PARTS)).map((e) => `${e.part} ${e.meanings.map((m) => m.eng).join(",")}`);

describe("entrySort", () => {
  it("orders parts as the config does, with undeclared parts last by key", () => {
    expect(order([entry("adv."), entry("zz"), entry("N"), entry("b"), entry("V")])).toEqual([
      "V x",
      "N x",
      "adv. x",
      "b x",
      "zz x",
    ]);
  });

  it("puts obsolete entries last, whatever their part", () => {
    expect(order([entry("V", ["a"], true), entry("adv.", ["b"])])).toEqual(["adv. b", "V a"]);
  });

  it("orders a part's entries by each meaning in turn, then by meaning count", () => {
    expect(order([entry("N", ["b"]), entry("N", ["a", "c"]), entry("N", ["a"]), entry("N", ["a", "b"])])).toEqual([
      "N a",
      "N a,b",
      "N a,c",
      "N b",
    ]);
  });
});
