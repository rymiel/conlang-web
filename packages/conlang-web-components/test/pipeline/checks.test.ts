import { describe, expect, it, vi } from "vitest";

import { PipelinesConfig } from "../../src/lang/pipeline/config";
import { PipelineSet } from "../../src/lang/pipeline/set";
import { Groups, GROUPS } from "./helpers";

function checks(checks: Record<string, unknown>, pipelines: Record<string, string> = {}, groups: Groups = GROUPS) {
  return new PipelineSet({ groups, pipelines, checks: checks as PipelinesConfig["checks"] });
}

describe("checks", () => {
  it("reports load errors on the check", () => {
    const set = checks({
      "a-b": { require: "x", message: "m" },
      both: { require: "x", forbid: "y", message: "m" },
      neither: { message: "m" },
      noMessage: { forbid: "x", message: " " },
      input: { input: "gone", forbid: "x", message: "m" },
      group: { forbid: "{nope}", message: "m" },
      regex: { forbid: "(", message: "m" },
      empty: { require: "", message: "m" },
      extra: { forbid: "x", message: "m", requires: "y" },
      list: { forbid: "x", message: "m", input: 3 },
      notObject: "x",
    });
    expect(set.errors.map((e) => [e.check, e.message])).toEqual([
      ["a-b", '"a-b" isn\'t a valid check name. Use letters, digits and _.'],
      ["both", 'A check needs exactly one of "require", "forbid", "syllable" and "unchanged".'],
      ["neither", 'A check needs exactly one of "require", "forbid", "syllable" and "unchanged".'],
      ["noMessage", "A check needs a message."],
      ["input", 'There\'s no pipeline called "gone".'],
      ["group", "Unknown group {nope}."],
      ["regex", expect.stringContaining("Invalid regular expression")],
      ["empty", '"require" is empty.'],
      ["extra", 'Unknown field "requires".'],
      ["list", '"input" must be a string.'],
      ["notObject", "A check must be an object."],
    ]);
    expect(set.checks.size).toBe(0);
  });

  it("reports a checks field that isn't an object", () => {
    const set = new PipelineSet({ groups: {}, pipelines: {}, checks: [] as never });
    expect(set.errors).toEqual([{ message: '"checks" must be an object.' }]);
  });

  it("loads without a checks field", () => {
    const set = new PipelineSet({ groups: {}, pipelines: {} });
    expect(set.errors).toEqual([]);
    expect(set.check("anything")).toEqual([]);
  });

  it("anchors require to the whole word and expands groups", () => {
    const set = checks({ cv: { require: "(?:[^{vowel}]{V})+", message: "not CV" } });
    expect(set.checks.get("cv")!.regex).toEqual(/^(?:(?:[^aeiou][aeiou])+)$/);
    expect(set.check("tapa")).toEqual([]);
    expect(set.check("tapaa")).toEqual([{ check: "cv", message: "not CV" }]);
    expect(set.check("xtapa")).toEqual([{ check: "cv", message: "not CV" }]);
  });

  it("fails forbid on a match anywhere", () => {
    const set = checks({ clusters: { forbid: "aa|rr", message: "invalid cluster" } });
    expect(set.check("tara")).toEqual([]);
    expect(set.check("tarra")).toEqual([{ check: "clusters", message: "invalid cluster" }]);
    expect(set.check("taa")).toEqual([{ check: "clusters", message: "invalid cluster" }]);
  });

  it("checks a pipeline's output, running it once for every check that reads it", () => {
    const set = checks(
      {
        a: { input: "p", forbid: "y", message: "has y" },
        b: { input: "p", require: "[a-z]+", message: "not lowercase" },
        c: { forbid: "y", message: "spelling has y" },
      },
      { p: "x -> y" },
    );
    const run = vi.spyOn(set, "run");
    expect(set.check("ax")).toEqual([{ check: "a", message: "has y" }]);
    expect(run.mock.calls.map(([name]) => name)).toEqual(["p"]);
    expect(set.check("aX")).toEqual([{ check: "b", message: "not lowercase" }]);
  });

  it("reports a failing input pipeline as a failure of each check that reads it", () => {
    const set = checks({ a: { input: "p", forbid: "y", message: "has y" } }, { p: "@call p" });
    expect(set.check("x")).toEqual([{ check: "a", message: "error in p: Calls are nested more than 1000 deep." }]);
  });

  it("doesn't run while there are errors", () => {
    const set = checks({ a: { forbid: "(", message: "m" } });
    expect(() => set.check("x")).toThrow("The checks can't run while the pipelines have errors.");
  });
});

const CV = "(?<onset>[ptkms])?(?<nucleus>{V})";

function syllable(pattern: string, extra: Record<string, unknown> = {}, pipelines: Record<string, string> = {}) {
  const set = checks({ s: { syllable: pattern, message: "invalid syllable", ...extra } }, pipelines);
  expect(set.errors).toEqual([]);
  return set;
}

describe("syllable checks", () => {
  it("reports load errors on the check", () => {
    const set = checks({
      none: { syllable: "[^{vowel}]?{V}", message: "m" },
      numbered: { syllable: "(?<v>{V})\\1?", message: "m" },
      dollar: { syllable: "(?<v$>{V})", message: "m" },
      empty: { syllable: "(?<v>{V})?", message: "m" },
      both: { syllable: "(?<v>{V})", require: "x", message: "m" },
      duplicate: { syllable: "(?<v>{V})(?<v>{V})", message: "m" },
      blank: { syllable: "", message: "m" },
    });
    expect(set.errors.map((e) => [e.check, e.message])).toEqual([
      ["none", "A syllable regex needs at least one named part, such as (?<vowel>…)."],
      ["numbered", "A syllable regex can't use numbered backreferences. Name the group, and use \\k<name>."],
      ["dollar", 'The part name "v$" can\'t contain $.'],
      ["empty", "A syllable can't be empty, but this regex matches an empty string."],
      ["both", 'A check needs exactly one of "require", "forbid", "syllable" and "unchanged".'],
      ["duplicate", expect.stringContaining("Duplicate capture group name")],
      ["blank", '"syllable" is empty.'],
    ]);
    expect(set.checks.size).toBe(0);
  });

  it("builds the check and the splitter, renaming the parts in the lookahead copy", () => {
    const check = syllable(`(?<!q)${CV}[(?<x>)]?`).checks.get("s")!;
    const copy = "(?<!q)(?<onset$>[ptkms])?(?<nucleus$>[aeiou])[(?<x>)]?";
    expect(check.kind).toBe("syllable");
    expect(check.parts).toEqual(["onset", "nucleus"]);
    expect(check.regex).toEqual(new RegExp(`^(?:${copy})+$`));
    expect(check.splitter).toEqual(
      new RegExp(`(?<!q)(?<onset>[ptkms])?(?<nucleus>[aeiou])[(?<x>)]?(?=(?:${copy})*$)`, "y"),
    );
  });

  it("fails a word that has no valid split", () => {
    const set = syllable(`${CV}(?<coda>[ptkms])?`);
    expect(set.check("tapsa")).toEqual([]);
    expect(set.check("taps")).toEqual([{ check: "s", message: "invalid syllable" }]);
    expect(set.check("")).toEqual([{ check: "s", message: "invalid syllable" }]);
  });

  it("returns each syllable's parts, with an empty string for a missing part", () => {
    const set = syllable(`${CV}(?<coda>[ptkms])?`);
    expect(set.syllables("s", "tama")).toEqual([
      { onset: "t", nucleus: "a", coda: "m" },
      { onset: "", nucleus: "a", coda: "" },
    ]);
    expect(set.syllables("s", "taps")).toEqual([]);
  });

  it("takes the first valid split in the regex's order", () => {
    const lazy = syllable(`${CV}(?<coda>[ptkms])??`);
    expect(lazy.syllables("s", "tama").map((s) => s.onset + s.nucleus + s.coda)).toEqual(["ta", "ma"]);
    expect(lazy.syllables("s", "tamta").map((s) => s.onset + s.nucleus + s.coda)).toEqual(["tam", "ta"]);
  });

  it("backtracks inside a syllable until the rest of the word still splits", () => {
    const set = syllable("(?<onset>[tk])?(?<nucleus>{V})(?<coda>s|sk)?");
    expect(set.syllables("s", "ask")).toEqual([{ onset: "", nucleus: "a", coda: "sk" }]);
    expect(set.syllables("s", "aska").map((s) => s.onset + s.nucleus + s.coda)).toEqual(["as", "ka"]);
  });

  it("gives each syllable its own named backreferences", () => {
    const set = syllable("(?<onset>[ptk])(?<nucleus>{V})\\k<nucleus>");
    expect(set.check("taatii")).toEqual([]);
    expect(set.check("taati")).toEqual([{ check: "s", message: "invalid syllable" }]);
    expect(set.syllables("s", "taatii")).toEqual([
      { onset: "t", nucleus: "a" },
      { onset: "t", nucleus: "i" },
    ]);
  });

  it("finds parts named inside a string group", () => {
    const set = checks({ s: { syllable: "{syl}", message: "m" } }, {}, { ...GROUPS, syl: CV });
    expect(set.errors).toEqual([]);
    expect(set.checks.get("s")!.parts).toEqual(["onset", "nucleus"]);
    expect(set.syllables("s", "kasa")).toEqual([
      { onset: "k", nucleus: "a" },
      { onset: "s", nucleus: "a" },
    ]);
  });

  it("splits the output of its input pipeline", () => {
    const set = syllable(CV, { input: "p" }, { p: "- -> ∅" });
    expect(set.syllables("s", "ta-ma")).toEqual([
      { onset: "t", nucleus: "a" },
      { onset: "m", nucleus: "a" },
    ]);
  });

  it("only splits with a syllable check that exists", () => {
    const set = checks({ r: { require: "x", message: "m" } });
    expect(() => set.syllables("nope", "x")).toThrow('There\'s no check called "nope".');
    expect(() => set.syllables("r", "x")).toThrow('"r" isn\'t a syllable check.');
  });
});

describe("unchanged checks", () => {
  const pipelines = { strip: "@flag !keep\nh -> ∅", same: "x -> x" };

  it("fail a word that the input pipeline changes, with the given flags", () => {
    const set = checks({ plain: { input: "strip", unchanged: true, message: "has h" } }, pipelines);
    expect(set.errors).toEqual([]);
    expect(set.checks.get("plain")).toMatchObject({ kind: "unchanged", regex: null });
    expect(set.check("ta")).toEqual([]);
    expect(set.check("ha")).toEqual([{ check: "plain", message: "has h" }]);
    expect(set.check("ha", { keep: true })).toEqual([]);
  });

  it("exempt a word whose output the except regex matches", () => {
    const set = checks({ plain: { input: "strip", unchanged: true, except: "^a", message: "m" } }, pipelines);
    expect(set.check("ha")).toEqual([]);
    expect(set.check("hi")).toEqual([{ check: "plain", message: "m" }]);
  });

  it("need an input, and true as the value", () => {
    const set = checks(
      { none: { unchanged: true, message: "m" }, text: { input: "same", unchanged: "yes", message: "m" } },
      pipelines,
    );
    expect(set.errors.map((e) => [e.check, e.message])).toEqual([
      ["none", "An unchanged check needs an input pipeline, whose output it compares with the word."],
      ["text", '"unchanged" must be true.'],
    ]);
  });
});

describe("except", () => {
  it("exempts a word that it matches anywhere, for every kind of check", () => {
    const set = checks({
      f: { forbid: "aa", except: "∅", message: "has aa" },
      s: { syllable: CV, except: "∅", message: "invalid syllable" },
    });
    expect(set.errors).toEqual([]);
    expect(set.check("taa")).toEqual([{ check: "f", message: "has aa" }]);
    expect(set.check("taa∅")).toEqual([]);
    expect(set.check("∅rk")).toEqual([]);
    expect(set.check("rk")).toEqual([{ check: "s", message: "invalid syllable" }]);
  });

  it("gives an exempt word no syllables", () => {
    const set = syllable(CV, { except: "^ta$" });
    expect(set.syllables("s", "ta")).toEqual([]);
    expect(set.syllables("s", "tata")).toHaveLength(2);
  });

  it("expands groups and reports load errors", () => {
    const set = checks({
      list: { forbid: "x", except: 3, message: "m" },
      empty: { forbid: "x", except: "", message: "m" },
      group: { forbid: "x", except: "{nope}", message: "m" },
      regex: { forbid: "x", except: "(", message: "m" },
    });
    expect(set.errors.map((e) => [e.check, e.message])).toEqual([
      ["list", '"except" must be a string.'],
      ["empty", '"except" is empty.'],
      ["group", "Unknown group {nope}."],
      ["regex", expect.stringContaining("Invalid regular expression")],
    ]);
    expect(checks({ v: { forbid: "x", except: "{V}$", message: "m" } }).checks.get("v")!.except).toEqual(/[aeiou]$/);
  });
});

describe("@syllabify", () => {
  const lazy = { s: { syllable: `${CV}(?<coda>[ptkms])??`, except: "x", message: "invalid syllable" } };

  it("is a step that uses a syllable check", () => {
    const set = checks(lazy, { p: "@syllabify s" });
    expect(set.errors).toEqual([]);
    expect(set.get("p")!.steps.map((s) => s.action)).toEqual([
      { kind: "syllabify", name: "s", check: set.checks.get("s") },
    ]);
  });

  it("reports a missing check name, a missing check, and a check of another kind", () => {
    const set = checks(
      { r: { require: "x", message: "m" } },
      { a: "@syllabify", b: "@syllabify nope", c: "@syllabify r", d: "@first\n@syllabify r" },
    );
    expect(set.errors.map((e) => [e.pipeline, e.line, e.message])).toEqual([
      ["a", 1, "@syllabify needs a check name."],
      ["b", 1, 'There\'s no check called "nope".'],
      ["c", 1, '"r" isn\'t a syllable check.'],
      ["d", 2, '"r" isn\'t a syllable check.'],
    ]);
    expect(checks(lazy, { p: "@first\n@syllabify s" }).errors).toEqual([
      { pipeline: "p", line: 1, message: "@first applies only to rules and tables." },
    ]);
  });

  it("reports nothing more for a check that has errors", () => {
    const set = checks({ s: { syllable: "(?<v>{V}", message: "m" } }, { p: "@syllabify s" });
    expect(set.errors.map((e) => e.check ?? e.pipeline)).toEqual(["s"]);
  });

  it("joins the syllables with dots", () => {
    const set = checks(lazy, { p: "@syllabify s" });
    expect(set.run("p", "tamta")).toBe("tam.ta");
    expect(set.run("p", "a")).toBe("a");
  });

  it("leaves a word unchanged when it has no valid split or is exempt", () => {
    const set = checks(lazy, { p: "@syllabify s" });
    expect(set.run("p", "tsk")).toBe("tsk");
    expect(set.run("p", "tamax")).toBe("tamax");
  });

  it("takes conditions and shows in the trace", () => {
    const set = checks(lazy, { p: "a -> o\n@if ^t\n@syllabify s" });
    expect(set.run("p", "mama")).toBe("momo");
    expect(set.trace("p", "tama")).toEqual({
      result: "to.mo",
      steps: [
        { pipeline: "p", line: 1, result: "tomo" },
        { pipeline: "p", line: 3, result: "to.mo" },
      ],
    });
  });
});
