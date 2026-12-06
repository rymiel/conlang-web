import { describe, expect, it, vi } from "vitest";

import {
  cachedRows,
  compareRows,
  Comparison,
  comparisonSummary,
  entryPoints,
  hasChanges,
  pairSubs,
  PhraseRun,
  ResultRow,
  runPhrase,
  runRow,
  SubRow,
} from "../../src/lang/pipeline/preview";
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

const SAVED = {
  inner: "a -> b",
  twice: "@call inner\n@call inner",
  skip: "@if z\n@call inner",
  loop: "@call inner\n@call loop",
};

/** Each sub-row as its input, output and number of changes, or its kind. */
function subs(row: ResultRow) {
  return row.subs.map((s) =>
    s.kind === "notCalled" ? s.kind : [s.kind, s.run.runs[0].word, s.run.end, s.run.changes],
  );
}

describe("running a phrase", () => {
  it("runs each word, and joins the results", () => {
    const run = runPhrase(load(SAVED), "inner", "aa  xa", {});
    expect(run.runs.map((r) => [r.word, r.end])).toEqual([
      ["aa", "bb"],
      ["xa", "xb"],
    ]);
    expect([run.end, run.changes]).toEqual(["bb xb", 2]);
  });

  it("splits words as the sites do, and joins phrases with a bar", () => {
    const run = runPhrase(load(SAVED), "inner", "-aa_xa, ba-", {});
    expect(run.runs.map((r) => r.word)).toEqual(["aa", "xa", "ba"]);
    expect(run.end).toBe("bb xb | bb");
  });

  it("keeps a word with no letters without running it", () => {
    const run = runPhrase(load(SAVED), "inner", "a / a", {});
    expect(run.runs.map((r) => [r.word, r.end, r.trace === null])).toEqual([
      ["a", "b", false],
      ["/", "/", true],
      ["a", "b", false],
    ]);
    expect([run.end, run.changes]).toEqual(["b / b", 2]);
  });

  it("has no result when a word fails", () => {
    const run = runPhrase(load(SAVED), "loop", "a", {});
    expect(run.end).toBeNull();
    expect(run.runs[0].error?.message).toMatch(/more than/);
  });
});

describe("result rows", () => {
  const row = { key: "k", text: "ab", entry: { part: "N" } };

  it("run the pipeline directly, as one sub-row", () => {
    const result = runRow(load(SAVED), "inner", null, row, {});
    expect([result.key, result.word, result.end]).toEqual(["k", "ab", undefined]);
    expect(subs(result)).toEqual([["run", "ab", "bb", 1]]);
  });

  it("have a sub-row per call of a step, changed or not, and the caller's result", () => {
    const result = runRow(load(SAVED), "inner", "twice", row, {});
    expect(subs(result)).toEqual([
      ["run", "ab", "bb", 1],
      ["run", "bb", "bb", 0],
    ]);
    expect(result.end).toBe("bb");
  });

  it("split words as the sites do, calling the caller on each word with letters", () => {
    const result = runRow(load(SAVED), "inner", "twice", { key: "k", text: "-a / a, a", entry: { part: "N" } }, {});
    expect(subs(result).map((s) => s[1])).toEqual(["a", "b", "a", "b", "a", "b"]);
    expect(result.end).toBe("b / b | b");
  });

  it("say so when the caller doesn't call the step", () => {
    const result = runRow(load(SAVED), "inner", "skip", row, {});
    expect(subs(result)).toEqual(["notCalled"]);
    expect(result.end).toBe("ab");
  });

  it("show the caller's own run when the caller fails", () => {
    const result = runRow(load(SAVED), "inner", "loop", row, {});
    expect(result.subs.map((s) => [s.kind, s.kind === "notCalled" ? null : s.run.pipeline])).toEqual([
      ["callerError", "loop"],
    ]);
    expect(result.end).toBeNull();
  });

  it("are run once per caller, and missing for a caller the set doesn't have", () => {
    const set = load(SAVED);
    const calls = vi.spyOn(set, "calls");
    const rowsFor = cachedRows(set, "inner", [row, { key: "l", text: "x", entry: { part: "N" } }]);
    expect(rowsFor("twice")).toBe(rowsFor("twice"));
    expect(calls).toHaveBeenCalledTimes(2);
    expect(rowsFor("nowhere")).toBeNull();
    expect(cachedRows(null, "inner", [row])("twice")).toBeNull();
  });

  it("run each word with its part's flags", () => {
    const set = new PipelineSet({ groups: {}, pipelines: { p: "@flag x\na -> b" }, flags: { V: ["x"] } });
    const rows = cachedRows(set, "p", [row, { ...row, key: "l", entry: { part: "V" } }])(null)!;
    expect(rows.map((r) => subs(r))).toEqual([[["run", "ab", "ab", 0]], [["run", "ab", "bb", 1]]]);
  });
});

describe("comparing with saved", () => {
  const inputs = [
    { key: "k", text: "ab", entry: { part: "N" } },
    { key: "l", text: "xy", entry: { part: "V" } },
  ];
  const compare = (draft: Record<string, string>, caller: string | null, resultsOnly = false) => {
    const rows = cachedRows(load({ ...SAVED, ...draft }), "inner", inputs)(caller)!;
    const savedRows = cachedRows(load(SAVED), "inner", inputs)(caller)!;
    const { differing, changed, total } = compareRows(rows, savedRows, caller !== null, resultsOnly);
    return { words: differing.map((p) => p.draft.word), changed, total };
  };

  it("lists the words that differ, counting each word once when run directly", () => {
    expect(compare({ inner: "a -> c" }, null)).toEqual({ words: ["ab"], changed: 1, total: 2 });
  });

  it("lists the words whose part's flags change what they give", () => {
    const pipelines = { p: "@flag x\na -> b" };
    const rows = cachedRows(new PipelineSet({ groups: {}, pipelines, flags: { V: ["x"] } }), "p", inputs)(null)!;
    const savedRows = cachedRows(new PipelineSet({ groups: {}, pipelines }), "p", inputs)(null)!;
    expect(compareRows(rows, savedRows, false, false).differing.map((p) => p.draft.word)).toEqual([]);
    const both = [...inputs, { key: "m", text: "ba", entry: { part: "V" } }];
    const draft = cachedRows(new PipelineSet({ groups: {}, pipelines, flags: { V: ["x"] } }), "p", both)(null)!;
    const saved = cachedRows(new PipelineSet({ groups: {}, pipelines }), "p", both)(null)!;
    expect(compareRows(draft, saved, false, false).differing.map((p) => p.draft.word)).toEqual(["ba"]);
  });

  it("counts each call of a step, the larger of saved and draft", () => {
    expect(compare({ inner: "a -> c" }, "twice")).toEqual({ words: ["ab"], changed: 2, total: 4 });
  });

  it("compares the whole trace, or only the results", () => {
    const sameResult = { inner: "a -> c\nc -> b" };
    expect(compare(sameResult, "twice")).toEqual({ words: ["ab"], changed: 2, total: 4 });
    expect(compare(sameResult, "twice", true)).toEqual({ words: [], changed: 0, total: 2 });
    expect(compare({ inner: "a -> c" }, "twice", true)).toEqual({ words: ["ab"], changed: 1, total: 2 });
  });
});

describe("comparison summaries", () => {
  const counted = (changed: number, total: number): Comparison => ({ differing: [], changed, total });

  it("count words for a pipeline run directly, and inputs through a caller", () => {
    expect(comparisonSummary(new Map([[null, counted(1, 2)]]), null, false)).toBe(
      "1 of 2 words differ from the saved pipelines.",
    );
    expect(comparisonSummary(new Map([[null, counted(0, 2)]]), null, false)).toBe(
      "None of the 2 words differ from the saved pipelines.",
    );
    expect(comparisonSummary(new Map([["twice", counted(2, 4)]]), "twice", false)).toBe(
      "2 of 4 inputs through twice differ from the saved pipelines.",
    );
    expect(comparisonSummary(new Map([[null, counted(1, 2)]]), null, true)).toBe(
      "1 of 2 results differ from the saved pipelines.",
    );
  });

  it("sum every caller, then give the chosen one's share, leaving out new callers", () => {
    const comparisons = new Map<string | null, Comparison | null>([
      [null, counted(3, 10)],
      ["b", counted(1, 5)],
      ["c", null],
    ]);
    expect(comparisonSummary(comparisons, "b", false)).toBe(
      "4 of 15 inputs differ from the saved pipelines, 1 of 5 through b.",
    );
    expect(comparisonSummary(comparisons, null, true)).toBe(
      "4 of 15 results differ from the saved pipelines, 3 of 10 directly.",
    );
    expect(comparisonSummary(comparisons, "c", false)).toBe("4 of 15 inputs differ from the saved pipelines.");
  });
});

describe("sub-rows", () => {
  const phrase = (word: string, changes: number, end: string | null = word): PhraseRun => {
    const runs = [{ word, trace: null, end, error: null }];
    return { pipeline: "p", phrases: [runs], runs, end, changes };
  };
  const run = (word: string, changes: number, end: string | null = word): SubRow => ({
    kind: "run",
    run: phrase(word, changes, end),
  });
  const row = (...subs: SubRow[]): ResultRow => ({ key: "k", word: "w", subs });

  it("pair saved and draft by position when there are as many, otherwise list the saved ones first", () => {
    const [a, b, c] = [run("a", 0), run("b", 0), run("c", 0)];
    expect(pairSubs(row(a, b), row(c, a))).toEqual([
      [a, c],
      [b, a],
    ]);
    expect(pairSubs(row(a), row(b, c))).toEqual([
      [a, null],
      [null, b],
      [null, c],
    ]);
  });

  it("have changes when a call changed the word, failed, or its caller failed", () => {
    expect(hasChanges(row(run("a", 0), run("b", 0)))).toBe(false);
    expect(hasChanges(row(run("a", 0), run("b", 1)))).toBe(true);
    expect(hasChanges(row(run("a", 0, null)))).toBe(true);
    expect(hasChanges(row({ kind: "callerError", run: phrase("a", 0) }))).toBe(true);
    expect(hasChanges(row({ kind: "notCalled" }))).toBe(false);
  });
});
