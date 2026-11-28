import { describe, expect, it } from "vitest";

import { sameFields } from "../src/util";

describe("sameFields", () => {
  it("compares primitives", () => {
    expect(sameFields("a", "a")).toBe(true);
    expect(sameFields("a", "b")).toBe(false);
    expect(sameFields(null, undefined)).toBe(false);
    expect(sameFields(null, {})).toBe(false);
  });

  it("treats a key set to undefined as absent", () => {
    expect(sameFields({ lemma: "a", gloss: undefined }, { lemma: "a" })).toBe(true);
    expect(sameFields({ lemma: "a", modern: null }, { lemma: "a" })).toBe(false);
  });

  it("compares nested objects and arrays", () => {
    const irregular = { current: ["a", "b"], old: ["c", "d"] };
    expect(sameFields({ irregular }, { irregular: structuredClone(irregular) })).toBe(true);
    expect(sameFields({ irregular }, { irregular: { ...irregular, old: ["c", ""] } })).toBe(false);
    expect(sameFields(["a"], ["a", "b"])).toBe(false);
    expect(sameFields([], {})).toBe(false);
  });
});
