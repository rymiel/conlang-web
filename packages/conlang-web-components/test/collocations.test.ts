import { describe, expect, it } from "vitest";

import { CollocationMember } from "../src/apiTypes";
import { collocationIndex, isCollocation, lemmaParts } from "../src/site/collocations";
import { Entry } from "../src/site/types";

function entry(hash: string, members?: CollocationMember[]): Entry {
  return { hash, stored: { hash, members } } as unknown as Entry;
}

describe("collocationIndex", () => {
  const lamp = entry("lamp", [
    { word: "light", meaning: "l2" },
    { word: "lamp", meaning: "l1" },
  ]);
  const fire = entry("fire", [
    { word: "light", meaning: "l1" },
    { word: "fire", meaning: "f1" },
  ]);
  const twice = entry("twice", [
    { word: "light", meaning: "l2" },
    { word: "light", meaning: "l2" },
  ]);
  const index = collocationIndex([lamp, fire, twice, entry("plain")]);
  const hashes = (found: readonly Entry[]) => found.map((e) => e.hash);

  it("lists a word's collocations, each once", () => {
    expect(hashes(index.of("light"))).toEqual(["lamp", "fire", "twice"]);
    expect(hashes(index.of("plain"))).toEqual([]);
  });

  it("lists a meaning's collocations", () => {
    expect(hashes(index.of("light", "l1"))).toEqual(["fire"]);
    expect(hashes(index.of("light", "l2"))).toEqual(["lamp", "twice"]);
    expect(hashes(index.of("light", "l3"))).toEqual([]);
  });
});

describe("isCollocation", () => {
  it("needs at least one member", () => {
    expect(isCollocation({ members: [{ word: "a", meaning: "m" }] })).toBe(true);
    expect(isCollocation({ members: [] })).toBe(false);
    expect(isCollocation({})).toBe(false);
  });
});

describe("lemmaParts", () => {
  it("marks whole words equal to the member's lemma", () => {
    expect(lemmaParts("pǎt gèetde", "gèetde")).toEqual([
      { text: "pǎt", member: false },
      { text: " ", member: false },
      { text: "gèetde", member: true },
    ]);
    expect(lemmaParts("pǎtpǎt gèetde", "pǎt").some((p) => p.member)).toBe(false);
  });
});
