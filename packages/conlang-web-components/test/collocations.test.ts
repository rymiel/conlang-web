import { describe, expect, it } from "vitest";

import { CollocationMember } from "../src/apiTypes";
import {
  appendMember,
  collocationIndex,
  collocationPart,
  findMember,
  FormLookup,
  inLemmaOrder,
  isCollocation,
  lemmaParts,
} from "../src/site/collocations";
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

describe("collocationPart", () => {
  const word = (part: string, members: CollocationMember[] = []) => ({ part, stored: { members } }) as unknown as Entry;
  const member = { word: "a", meaning: "m" };

  it("is the part most collocations use", () => {
    expect(collocationPart([word("phrase", [member]), word("colloc.", [member]), word("colloc.", [member])])).toBe(
      "colloc.",
    );
    expect(collocationPart([word("N"), word("N"), word("phrase", [member])])).toBe("phrase");
    expect(collocationPart([word("N")])).toBeUndefined();
  });
});

/** Finds lemmas exactly, and words with the suffix -tā on a lemma. */
const lookup: FormLookup = (form) => {
  const lemmas: Record<string, string> = { ŋít: "hurt", húm: "head", "wá tjī": "there", fěem: "rain", tjī: "cop" };
  const found = [form, form.replace(/tā$/, "")].flatMap((f) => (f in lemmas ? [{ hash: lemmas[f] }] : []));
  return found;
};

describe("findMember", () => {
  it("finds a member by its lemma", () => {
    expect(findMember("ŋít húm", "head", lookup)).toEqual({ start: 1, end: 2 });
  });

  it("finds a member written inflected", () => {
    expect(findMember("ŋíttā húm", "hurt", lookup)).toEqual({ start: 0, end: 1 });
  });

  it("finds a member with a multi-word lemma, preferring the longest run", () => {
    expect(findMember("wá tjī fěem", "there", lookup)).toEqual({ start: 0, end: 2 });
    expect(findMember("wá tjī fěem", "cop", lookup)).toEqual({ start: 1, end: 2 });
  });

  it("misses a member that isn't in the lemma", () => {
    expect(findMember("ŋíttā húm", "rain", lookup)).toBeUndefined();
    expect(findMember("", "rain", lookup)).toBeUndefined();
  });
});

describe("inLemmaOrder", () => {
  it("sorts by position in the lemma, unfound members last", () => {
    const members = ["head", "rain", "hurt"];
    expect(inLemmaOrder(members, (m) => findMember("ŋíttā húm", m, lookup))).toEqual(["hurt", "head", "rain"]);
  });
});

describe("appendMember", () => {
  it("adds the member's lemma after a space", () => {
    expect(appendMember("", "pǎt")).toBe("pǎt");
    expect(appendMember("pǎt", "gèetde")).toBe("pǎt gèetde");
    expect(appendMember("pǎt ", "gèetde")).toBe("pǎt gèetde");
  });
});

describe("lemmaParts", () => {
  it("marks the member's run of words, with the spaces inside it", () => {
    expect(lemmaParts("ŋíttā húm", { start: 0, end: 1 })).toEqual([
      { text: "ŋíttā", member: true },
      { text: " húm", member: false },
    ]);
    expect(lemmaParts("wá tjī fěem", { start: 0, end: 2 })).toEqual([
      { text: "wá tjī", member: true },
      { text: " fěem", member: false },
    ]);
    expect(lemmaParts("a b c", { start: 1, end: 2 })).toEqual([
      { text: "a ", member: false },
      { text: "b", member: true },
      { text: " c", member: false },
    ]);
  });

  it("marks nothing without a run", () => {
    expect(lemmaParts("pǎt gèetde", undefined)).toEqual([{ text: "pǎt gèetde", member: false }]);
  });
});
