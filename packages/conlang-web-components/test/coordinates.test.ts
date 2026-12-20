import { describe, expect, it } from "vitest";

import { loadCoordinates, setsOf } from "../src/site/coordinates";

describe("loadCoordinates", () => {
  it("keeps the sets in config order, named by their keys", () => {
    const sets = loadCoordinates({
      "cardinal directions": { members: ["n", "e", "s", "w"], glosses: true },
      seasons: { members: ["spring", "summer"] },
    });
    expect(sets).toEqual([
      { name: "cardinal directions", members: ["n", "e", "s", "w"], glosses: true },
      { name: "seasons", members: ["spring", "summer"], glosses: false },
    ]);
  });

  it("loads a missing or malformed key as no sets", () => {
    expect(loadCoordinates(undefined)).toEqual([]);
    expect(loadCoordinates([])).toEqual([]);
  });
});

describe("setsOf", () => {
  it("finds every set a word is in", () => {
    const sets = loadCoordinates({ a: { members: ["x", "y"] }, b: { members: ["y"] }, c: { members: ["z"] } });
    expect(setsOf(sets, "y").map((s) => s.name)).toEqual(["a", "b"]);
    expect(setsOf(sets, "w")).toEqual([]);
  });
});
