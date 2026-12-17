import { describe, expect, it } from "vitest";

import { labelClass, labelsForPart, loadLabels, missingLabels, wordGroups, wordLabelNames } from "../src/site/labels";

const groups = loadLabels([
  {
    name: "valency",
    on: "word",
    parts: ["V"],
    required: ["V"],
    class: true,
    labels: [{ name: "transitive", abbr: "tr" }, "copula"],
  },
  { name: "attaches", on: "word", parts: ["affix", "part."], required: ["affix"], labels: ["noun", "verb"] },
  { name: "domain", on: "word", labels: ["religious"] },
  { name: "register", on: "meaning", labels: ["poetic"] },
]);

describe("loadLabels", () => {
  it("turns plain labels into objects", () => {
    expect(groups[0]!.labels).toEqual([{ name: "transitive", abbr: "tr" }, { name: "copula" }]);
  });

  it("reads anything but an array as no groups", () => {
    expect(loadLabels(undefined)).toEqual([]);
    expect(loadLabels({})).toEqual([]);
  });
});

describe("wordGroups", () => {
  it("lists the word groups offered on a part, in config order", () => {
    expect(wordGroups(groups, "V").map((g) => g.name)).toEqual(["valency", "domain"]);
    expect(wordGroups(groups, "N").map((g) => g.name)).toEqual(["domain"]);
  });
});

describe("wordLabelNames", () => {
  it("gives the labels of groups offered on the part, in config order", () => {
    const word = { part: "V", labels: { domain: "religious", valency: "transitive", attaches: "verb" } };
    expect(wordLabelNames(groups, word)).toEqual(["transitive", "religious"]);
  });

  it("keeps a label the config doesn't have", () => {
    expect(wordLabelNames(groups, { part: "V", labels: { valency: "avalent" } })).toEqual(["avalent"]);
  });
});

describe("labelClass", () => {
  it("is the class group's label, by abbr or else name", () => {
    expect(labelClass(groups, { part: "V", labels: { valency: "transitive" } })).toBe("tr");
    expect(labelClass(groups, { part: "V", labels: { valency: "copula" } })).toBe("copula");
  });

  it("is absent without one, or when the group isn't offered on the part", () => {
    expect(labelClass(groups, { part: "V" })).toBeUndefined();
    expect(labelClass(groups, { part: "N", labels: { valency: "transitive" } })).toBeUndefined();
  });
});

describe("missingLabels", () => {
  it("lists the required groups without a label", () => {
    expect(missingLabels(groups, { part: "V" }).map((g) => g.name)).toEqual(["valency"]);
    expect(missingLabels(groups, { part: "V", labels: { valency: "copula" } })).toEqual([]);
    expect(missingLabels(groups, { part: "part." })).toEqual([]);
    expect(missingLabels(groups, { part: "affix" }).map((g) => g.name)).toEqual(["attaches"]);
  });
});

describe("labelsForPart", () => {
  it("drops the groups not offered on the new part", () => {
    expect(labelsForPart(groups, { valency: "transitive", domain: "religious" }, "N")).toEqual({ domain: "religious" });
    expect(labelsForPart(groups, { valency: "transitive" }, "N")).toBeUndefined();
  });

  it("keeps groups the config doesn't have", () => {
    expect(labelsForPart(groups, { old: "x" }, "N")).toEqual({ old: "x" });
  });
});
