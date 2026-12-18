import { describe, expect, it } from "vitest";

import {
  joinLabels,
  labelClass,
  labelsForPart,
  loadLabels,
  meaningGroups,
  meaningLabel,
  meaningLabelProblems,
  missingLabels,
  splitLabels,
  wordGroups,
  wordLabelList,
  wordLabelProblems,
} from "../src/site/labels";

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
  {
    name: "derivation",
    on: "meaning",
    parts: ["V"],
    requires: { valency: ["transitive"] },
    labels: ["antipassive", "reflexive"],
  },
  { name: "register", on: "meaning", labels: ["poetic", { name: "humble", description: "speaking of oneself" }] },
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

describe("wordLabelList", () => {
  it("gives the labels of groups offered on the part, in config order", () => {
    const word = { part: "V", labels: { domain: "religious", valency: "transitive", attaches: "verb" } };
    expect(wordLabelList(groups, word)).toEqual([{ name: "transitive", abbr: "tr" }, { name: "religious" }]);
  });

  it("keeps a label the config doesn't have", () => {
    expect(wordLabelList(groups, { part: "V", labels: { valency: "avalent" } })).toEqual([{ name: "avalent" }]);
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

describe("meaningGroups", () => {
  it("lists the meaning groups offered on a part", () => {
    expect(meaningGroups(groups, "V").map((g) => g.name)).toEqual(["derivation", "register"]);
    expect(meaningGroups(groups, "N").map((g) => g.name)).toEqual(["register"]);
  });
});

describe("meaningLabel", () => {
  it("finds a label with its group, or gives a one-off", () => {
    expect(meaningLabel(groups, "humble")).toMatchObject({
      group: { name: "register" },
      label: { description: "speaking of oneself" },
    });
    expect(meaningLabel(groups, "by extension")).toEqual({ name: "by extension" });
    expect(meaningLabel(groups, "transitive")).toEqual({ name: "transitive" });
  });
});

describe("splitLabels", () => {
  it("splits on commas, trims, and drops empty and repeated labels", () => {
    expect(splitLabels(" poetic,humble , ,poetic")).toEqual(["poetic", "humble"]);
    expect(splitLabels(undefined)).toEqual([]);
  });
});

describe("joinLabels", () => {
  it("puts config labels in config order, then one-offs in the order given", () => {
    expect(joinLabels(groups, ["temporal", "humble", "antipassive", "by extension", "poetic"])).toBe(
      "antipassive, poetic, humble, temporal, by extension",
    );
  });

  it("gives nothing for no labels", () => {
    expect(joinLabels(groups, [])).toBeUndefined();
  });
});

describe("wordLabelProblems", () => {
  it("finds unknown groups and labels, groups not on the part, and missing labels", () => {
    expect(wordLabelProblems(groups, { part: "V", labels: { valency: "avalent", mood: "x" } })).toEqual([
      "avalent isn't a valency label",
      "Unknown label group mood",
    ]);
    expect(wordLabelProblems(groups, { part: "N", labels: { valency: "transitive" } })).toEqual([
      "valency doesn't apply to this part",
    ]);
    expect(wordLabelProblems(groups, { part: "affix" })).toEqual(["Missing attaches"]);
    expect(wordLabelProblems(groups, { part: "V", labels: { valency: "copula" } })).toEqual([]);
  });
});

describe("meaningLabelProblems", () => {
  const transitive = { part: "V", labels: { valency: "transitive" } };

  it("finds labels whose group isn't offered on the part", () => {
    expect(meaningLabelProblems(groups, { part: "N" }, "antipassive, poetic")).toEqual([
      "antipassive doesn't apply to this part",
    ]);
  });

  it("finds labels whose group requires a word label the word lacks", () => {
    expect(meaningLabelProblems(groups, { part: "V", labels: { valency: "copula" } }, "reflexive")).toEqual([
      "reflexive needs a transitive valency",
    ]);
    expect(meaningLabelProblems(groups, { part: "V" }, "reflexive")).toEqual(["reflexive needs a transitive valency"]);
    expect(meaningLabelProblems(groups, transitive, "reflexive, humble, by extension")).toEqual([]);
  });
});
