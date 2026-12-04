import { describe, expect, it } from "vitest";

import { entryPoints } from "../../src/lang/pipeline/preview";
import { PipelineSet } from "../../src/lang/pipeline/set";
import { load } from "./helpers";

describe("entry points", () => {
  const list = (set: PipelineSet, declared: readonly string[] = []) => entryPoints(set, declared).map((e) => e.name);

  it("follow the config order, and skip declared names that don't exist", () => {
    const set = load({ b: "", a: "" });
    expect(list(set, ["a", "b", "nowhere"])).toEqual(["b", "a"]);
  });

  it("include check inputs, even when a declared one calls them", () => {
    const set = new PipelineSet({
      groups: {},
      pipelines: { initialize: "@call prepare", prepare: "" },
      checks: { spelling: { input: "prepare", forbid: "x", message: "m" } },
    });
    expect(list(set, ["initialize"])).toEqual(["initialize", "prepare"]);
  });

  it("add the unreached pipelines that nothing unreached calls", () => {
    const set = load({ marked: "", normalize: "@call marked", phonemic: "", new: "@call new" });
    expect(list(set, ["phonemic"])).toEqual(["normalize", "phonemic", "new"]);
  });

  it("take the first pipeline of an unreached cycle, not one it calls", () => {
    const set = load({ d: "", a: "@call b\n@call d", b: "@call a" });
    expect(list(set)).toEqual(["a"]);
  });

  it("give each entry point its reach", () => {
    const set = load({
      phonemic: "@call initialize",
      phonetic: "@call phonemic\n@call sound_change",
      initialize: "",
      sound_change: "",
    });
    const points = entryPoints(set, ["phonemic", "phonetic"]);
    expect(points.map((p) => [p.name, [...p.reach].sort()])).toEqual([
      ["phonemic", ["initialize"]],
      ["phonetic", ["initialize", "phonemic", "sound_change"]],
    ]);
  });

  it("match the sites' call graphs", () => {
    const graph = (pipelines: Record<string, string>, checkInputs: Record<string, string>, declared: string[]) =>
      list(
        new PipelineSet({
          groups: {},
          pipelines,
          checks: Object.fromEntries(
            Object.entries(checkInputs).map(([k, input]) => [k, { input, forbid: "x", message: "m" }]),
          ),
        }),
        ["phonemic", "phonetic", ...declared],
      );
    expect(
      graph(
        {
          sound_change: "",
          normalize: "@call normalize_marked",
          normalize_marked: "",
          initialize: "",
          finalize: "",
          phonemic: "@call initialize\n@call finalize",
          phonetic: "@call initialize\n@call sound_change\n@call finalize",
          nonsyllabic: "@call initialize",
        },
        { clusters: "nonsyllabic" },
        ["normalize"],
      ),
    ).toEqual(["normalize", "phonemic", "phonetic", "nonsyllabic"]);
    expect(
      graph(
        {
          sound_change: "",
          phonemic: "@call initialize\n@call finalize",
          phonetic: "@call initialize\n@call sound_change\n@call finalize",
          initialize: "@call prepare",
          prepare: "",
          unmarked: "@call initialize",
          finalize: "",
        },
        { spelling: "prepare", syllables: "unmarked" },
        [],
      ),
    ).toEqual(["phonemic", "phonetic", "prepare", "unmarked"]);
    expect(
      graph(
        {
          sound_change: "",
          phonemic: "@call prepare",
          romanize: "",
          phonetic: "@call phonemic\n@call sound_change",
          prepare: "",
        },
        { syllables: "prepare" },
        ["romanize"],
      ),
    ).toEqual(["phonemic", "romanize", "phonetic", "prepare"]);
  });
});
