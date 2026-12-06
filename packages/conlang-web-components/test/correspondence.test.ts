import { describe, expect, it } from "vitest";

import { conversionIndex } from "../src/site/conversions";
import { CORRESPONDENCE_TABS, correspondenceRows, CorrespondenceTab } from "../src/site/correspondence";
import { AnyEntry } from "../src/site/types";

function entry(hash: string, fields: Record<string, unknown> = {}): AnyEntry {
  const stored = { hash, lemma: hash, part: "N", meanings: [], sections: [], ...fields };
  return { ...stored, stored } as unknown as AnyEntry;
}

const link = (word: string | null, expected?: string) => ({
  descendants: { fengrim: word === null ? null : { word, ...(expected && { expected }) } },
});

const fengrim = [
  entry("wi"),
  entry("tji"),
  entry("adj", { lemma: "hom" }),
  entry("num", { lemma: "hom", convertedFrom: "adj" }),
  entry("both"),
  entry("coined", { inherited: false }),
  entry("unlinked"),
  entry("old", { obsolete: true }),
  entry("marked", { inherited: false }),
];

const proto = [
  entry("wi", link("wi")),
  entry("tji", link("tji")),
  entry("tja", link("tji", "tje")),
  entry("tjo", link("tji", "tjo")),
  entry("hom", link("num")),
  entry("x", link("both")),
  entry("y", link("both")),
  entry("coined", link("coined")),
  entry("gone", link("nothing")),
  entry("unknown"),
  entry("none", link(null)),
  entry("obsolete", { obsolete: true }),
];

const rows = correspondenceRows(proto, fengrim, conversionIndex(fengrim), "fengrim", (lemma) => lemma);

function tab(id: CorrespondenceTab): string[] {
  const test = CORRESPONDENCE_TABS.find((t) => t.id === id)!.test;
  return rows.filter(test).map((r) => (r.kind === "ancestor" ? r.ancestor.hash : `+${r.group[0].hash}`));
}

describe("correspondenceRows", () => {
  it("names each link's problems", () => {
    const problems = Object.fromEntries(
      rows.flatMap((r) => (r.kind === "ancestor" ? [[r.ancestor.hash, r.problems.map((p) => p.kind)]] : [])),
    );
    expect(problems).toEqual({
      wi: [],
      tji: ["shared"],
      tja: ["moved", "shared"],
      tjo: ["shared"],
      hom: ["not root"],
      x: ["mismatch", "shared"],
      y: ["mismatch", "shared"],
      coined: ["not inherited"],
      gone: ["missing"],
      unknown: [],
      none: [],
    });
  });

  it("shows a linked word's whole group, root first", () => {
    const hom = rows.find((r) => r.kind === "ancestor" && r.ancestor.hash === "hom")!;
    expect(hom.group.map((e) => e.hash)).toEqual(["adj", "num"]);
  });

  it("lists unlinked roots, leaving out obsolete words", () => {
    expect(rows.filter((r) => r.kind === "descendant").map((r) => r.group[0].hash)).toEqual(["unlinked", "marked"]);
    expect(rows.some((r) => r.kind === "ancestor" && r.ancestor.hash === "obsolete")).toBe(false);
  });
});

describe("CORRESPONDENCE_TABS", () => {
  it("filters each tab on its own", () => {
    expect(tab("attention")).toEqual(["tji", "tja", "tjo", "hom", "x", "y", "coined", "gone"]);
    expect(tab("unknown")).toEqual(["unknown"]);
    expect(tab("unlinked")).toEqual(["+unlinked"]);
    expect(tab("irregular")).toEqual(["tja", "tjo"]);
    expect(tab("regular")).toEqual(["wi", "tji", "hom", "x", "y", "coined", "gone"]);
    expect(tab("none")).toEqual(["none"]);
    expect(tab("not-inherited")).toEqual(["+marked"]);
  });
});
