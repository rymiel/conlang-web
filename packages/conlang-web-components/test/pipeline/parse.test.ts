import { describe, expect, it } from "vitest";

import { PipelineSet } from "../../src/lang/pipeline/set";
import { EXAMPLES } from "./examples";
import { action, errors, GROUPS, load, parse, show, step } from "./helpers";

describe("lines", () => {
  it("classifies each line by its first character after trimming", () => {
    const { parsed, errors } = parse("  # a comment  \n\n  a -> b  \n@unicode NFC\r\n");
    expect(errors).toEqual([]);
    expect(parsed.steps.map((s) => [s.line, s.action.kind])).toEqual([
      [3, "rule"],
      [4, "unicode"],
    ]);
    expect(show(parsed.steps[0].action)).toMatchObject({ from: "a", to: "b", regex: "/a/g" });
  });

  it("treats an escaped # or @ as the start of a rule", () => {
    expect(show(action("\\# -> x"))).toMatchObject({ kind: "rule", from: "\\#", regex: "/\\#/g" });
    expect(show(action("\\@ -> x"))).toMatchObject({ kind: "rule", from: "\\@", regex: "/\\@/g" });
  });

  it("records the line of each step", () => {
    const { parsed } = parse("# c\n\na -> b\n@first\nc -> d");
    expect(parsed.steps.map((s) => s.line)).toEqual([3, 5]);
  });
});

describe("rules", () => {
  it("compiles from -> to into a global regex", () => {
    expect(action("a -> b")).toEqual({ kind: "rule", from: "a", to: "b", left: null, right: null, regex: /a/g });
  });

  it("compiles the context into a lookbehind and a lookahead", () => {
    expect(show(action("a -> b / x _ y"))).toMatchObject({ left: "x", right: "y", regex: "/(?<=x)a(?=y)/g" });
    expect(show(action("a -> b / x _"))).toMatchObject({ left: "x", right: null, regex: "/(?<=x)a/g" });
    expect(show(action("a -> b / _ y"))).toMatchObject({ left: null, right: "y", regex: "/a(?=y)/g" });
    expect(show(action("a -> b / _"))).toMatchObject({ left: null, right: null, regex: "/a/g" });
  });

  it("reads ∅ alone as empty on either side of the arrow", () => {
    expect(show(action("∅ -> j / i _"))).toMatchObject({ from: "", to: "j", regex: "/(?<=i)/g" });
    expect(action("x -> ∅")).toMatchObject({ from: "x", to: "" });
    expect(show(action("[∅] -> x"))).toMatchObject({ from: "[∅]", regex: "/[∅]/g" });
  });

  it("splits at the first spaced arrow and slash", () => {
    expect(action("a -> b -> c")).toMatchObject({ from: "a", to: "b -> c" });
    expect(action("a -> b / c / x _")).toMatchObject({ to: "b", left: "c / x" });
  });

  it("allows / and _ inside regexes", () => {
    expect(action("a/b_c -> d / x_y _ z")).toMatchObject({ from: "a/b_c", left: "x_y", right: "z" });
  });

  it("keeps to as a replacement string", () => {
    expect(action("(a)(b) -> $2$1")).toMatchObject({ to: "$2$1" });
    expect(action("a -> {unknown}")).toMatchObject({ to: "{unknown}" });
  });

  it("reports a rule without a spaced arrow", () => {
    expect(errors("a->b")).toEqual([[1, 'A rule needs " -> ", with a space on each side.']]);
  });

  it("reports a context without exactly one standalone _", () => {
    expect(errors("a -> b / x y")).toEqual([
      [1, 'The context needs a "_" with a space or the line\'s edge on each side.'],
    ]);
    expect(errors("a -> b / x_y")).toEqual([
      [1, 'The context needs a "_" with a space or the line\'s edge on each side.'],
    ]);
    expect(errors("a -> b / _ x _")).toEqual([[1, 'The context has more than one "_".']]);
  });

  it("reports an invalid regex", () => {
    expect(errors("(a -> b")).toEqual([[1, "Invalid regular expression: /(a/g: Unterminated group"]]);
    expect(errors("a -> b / [x _")).toEqual([
      [1, "Invalid regular expression: /(?<=[x)a/g: Unterminated character class"],
    ]);
  });

  it("reports a to that names a group, or a column outside a table rule", () => {
    expect(errors("x -> {voiced}")).toEqual([[1, 'Groups aren\'t expanded in "to".']]);
    expect(errors("{vowel} -> {V}")).toEqual([[1, 'Groups aren\'t expanded in "to".']]);
    expect(errors("x -> {voicing.voiced}")).toEqual([
      [1, 'Columns aren\'t expanded in "to", except in a table rule, {table.a} -> {table.b}.'],
    ]);
    expect(action("x -> {nope.a}")).toMatchObject({ kind: "rule", to: "{nope.a}" });
  });

  it("doesn't use a step that has errors", () => {
    expect(parse("a->b\n(c -> d").parsed.steps).toEqual([]);
  });
});

describe("table rules", () => {
  it("replace each item of one column with the item in the same row of another", () => {
    const table = action("{voicing.voiced} -> {voicing.voiceless}");
    expect(show(table)).toMatchObject({
      kind: "table",
      from: "{voicing.voiced}",
      to: "{voicing.voiceless}",
      regex: "/(?:dz|b|d)/g",
    });
    expect(table.kind === "table" && [...table.map]).toEqual([
      ["dz", "ts"],
      ["b", "p"],
      ["d", "t"],
    ]);
  });

  it("work in reverse", () => {
    const table = action("{voicing.voiceless} -> {voicing.voiced}");
    expect(table.kind === "table" && [...table.map]).toEqual([
      ["ts", "dz"],
      ["p", "b"],
      ["t", "d"],
    ]);
  });

  it("take a context", () => {
    expect(show(action("{voicing.voiced} -> {voicing.voiceless} / _ (?:\\.|$)"))).toMatchObject({
      kind: "table",
      right: "(?:\\.|$)",
      regex: "/(?:dz|b|d)(?=(?:\\.|$))/g",
    });
  });

  it("allow empty and repeated cells on the to side", () => {
    const table = action("{tone.letter} -> {tone.mark}");
    expect(table.kind === "table" && table.map.get("H")).toBe("");
    expect(table.kind === "table" && table.map.get("L")).toBe("\u030c");
    const names = action("{tone.letter} -> {tone.name}");
    expect(names.kind === "table" && [...names.map.values()]).toEqual(["low", "high", "low"]);
  });

  it("allow one empty cell on the from side", () => {
    const table = action("{tone.mark} -> {tone.letter}");
    expect(table.kind === "table" && table.map.get("")).toBe("H");
    expect(show(table)).toMatchObject({ regex: "/(?:\u030c|\u0301|)/g" });
  });

  it("need unique cells on the from side", () => {
    const tables = {
      t: {
        columns: ["a", "b"],
        rows: [
          ["", "x"],
          ["", "y"],
        ],
      },
    };
    expect(errors("{t.a} -> {t.b}", GROUPS, tables)).toEqual([
      [1, 'The column {t.a} has "∅" more than once, so it can\'t be the "from" side.'],
    ]);
    expect(errors("{tone.name} -> {tone.letter}")).toEqual([
      [1, 'The column {tone.name} has "low" more than once, so it can\'t be the "from" side.'],
    ]);
  });

  it("need two different columns of one table", () => {
    expect(errors("{voicing.voiced} -> {tone.mark}")).toEqual([
      [1, "A table rule needs two columns of one table, but {voicing.voiced} and {tone.mark} aren't."],
    ]);
    expect(errors("{voicing.voiced} -> {voicing.voiced}")).toEqual([
      [1, "A table rule needs two different columns, but both sides are {voicing.voiced}."],
    ]);
  });

  it("report unknown tables and columns", () => {
    expect(errors("{nope.a} -> {voicing.voiced}")).toEqual([[1, 'There\'s no table called "nope".']]);
    expect(errors("{voicing.voiced} -> {voicing.nope}")).toEqual([[1, 'The table "voicing" has no column "nope".']]);
  });

  it("need a column on each side, not list groups", () => {
    const groups = { ...GROUPS, voiceless: ["ts", "p", "t"] };
    expect(errors("{voiced} -> {voiceless}", groups)).toEqual([[1, 'Groups aren\'t expanded in "to".']]);
    expect(action("{voicing.voiced} -> {voicing.voiceless}").kind).toBe("table");
    expect(action("{voicing.voiced} -> x").kind).toBe("rule");
  });
});

describe("modifiers", () => {
  it("@first and @last set the position of the next rule or table", () => {
    expect(step("@first\na -> b").position).toBe("first");
    expect(step("@last\n{voicing.voiced} -> {voicing.voiceless}").position).toBe("last");
    expect(step("a -> b").position).toBeNull();
  });

  it("@if and @unless compile a regex with groups expanded", () => {
    expect(step("@if {V}\na -> b").conditions).toEqual([{ kind: "if", regex: /[aeiou]/ }]);
    expect(step("@unless '\na -> b").conditions).toEqual([{ kind: "unless", regex: /'/ }]);
  });

  it("take the rest of the line as their value", () => {
    expect(step("@if a b\nc -> d").conditions).toEqual([{ kind: "if", regex: /a b/ }]);
  });

  it("@flag tests a flag, or its absence with !", () => {
    expect(step("@flag stress\na -> b").conditions).toEqual([{ kind: "flag", name: "stress", negated: false }]);
    expect(step("@flag !nostress\na -> b").conditions).toEqual([{ kind: "flag", name: "nostress", negated: true }]);
  });

  it("stack, and apply to the step after them", () => {
    const s = step("@first\n@flag x\n@if a\n@unless b\nc -> d");
    expect(s.line).toBe(5);
    expect(s.position).toBe("first");
    expect(s.conditions.map((c) => c.kind)).toEqual(["flag", "if", "unless"]);
  });

  it("apply to calls and @unicode, except @first and @last", () => {
    expect(load({ p: "@flag x\n@call q", q: "" }).get("p")!.steps[0]).toMatchObject({
      action: { kind: "call", name: "q" },
      conditions: [{ kind: "flag", name: "x", negated: false }],
    });
    expect(step("@if a\n@unicode NFD")).toMatchObject({ action: { kind: "unicode", form: "NFD" } });
    expect(errors("@first\n@unicode NFC")).toEqual([[1, "@first applies only to rules and tables."]]);
    expect(load({ p: "@last\n@call p" }).errors).toEqual([
      { pipeline: "p", line: 1, message: "@last applies only to rules and tables." },
    ]);
  });

  it("report @first and @last on one step, or either twice", () => {
    expect(errors("@first\n@last\na -> b")).toEqual([[2, "A step can have only one of @first and @last."]]);
    expect(errors("@last\n@last\na -> b")).toEqual([
      [2, "@last is repeated."],
      [2, "A step can have only one of @first and @last."],
    ]);
  });

  it("report a wrong value", () => {
    expect(errors("@first x\na -> b")).toEqual([[1, "@first takes no value."]]);
    expect(errors("@if\na -> b")).toEqual([[1, "@if needs a value."]]);
    expect(errors("@unless (\na -> b")).toEqual([[1, "Invalid regular expression: /(/: Unterminated group"]]);
    expect(errors("@flag a-b\na -> b")).toEqual([[1, '"a-b" isn\'t a valid flag name. Use letters, digits and _.']]);
    expect(errors("@flag !\na -> b")).toEqual([[1, '"" isn\'t a valid flag name. Use letters, digits and _.']]);
  });

  it("drop their step when they have errors", () => {
    expect(parse("@if (\na -> b").parsed.steps).toEqual([]);
  });

  it("must be followed directly by a step", () => {
    expect(errors("@first\n# c\na -> b")).toEqual([
      [1, "@first must be followed directly by a step, but a comment comes first."],
    ]);
    expect(errors("@if x\n\na -> b")).toEqual([
      [1, "@if must be followed directly by a step, but a blank line comes first."],
    ]);
    expect(errors("a -> b\n@flag x\n@last")).toEqual([
      [2, "@flag must be followed directly by a step, but the pipeline ends first."],
      [3, "@last must be followed directly by a step, but the pipeline ends first."],
    ]);
  });

  it("aren't reported again when their step is invalid", () => {
    expect(errors("@first\na->b")).toEqual([[2, 'A rule needs " -> ", with a space on each side.']]);
    expect(errors("@first\n@bogus\na -> b")).toEqual([[2, "Unknown directive @bogus."]]);
  });
});

describe("steps", () => {
  it("@call runs a pipeline that exists, including itself", () => {
    const set = load({ p: "@call q\n@call p", q: "a -> b" });
    expect(set.errors).toEqual([]);
    expect(set.get("p")!.steps.map((s) => s.action)).toEqual([
      { kind: "call", name: "q" },
      { kind: "call", name: "p" },
    ]);
  });

  it("@call reports a missing pipeline or name", () => {
    expect(errors("@call nowhere")).toEqual([[1, 'There\'s no pipeline called "nowhere".']]);
    expect(errors("@call")).toEqual([[1, "@call needs a pipeline name."]]);
  });

  it("@unicode takes one of the four normalization forms", () => {
    for (const form of ["NFC", "NFD", "NFKC", "NFKD"]) {
      expect(action(`@unicode ${form}`)).toEqual({ kind: "unicode", form });
    }
    expect(errors("@unicode nfc")).toEqual([[1, "@unicode needs one of NFC, NFD, NFKC, NFKD."]]);
    expect(errors("@unicode")).toEqual([[1, "@unicode needs one of NFC, NFD, NFKC, NFKD."]]);
  });

  it("report unknown directives", () => {
    expect(errors("@bogus")).toEqual([[1, "Unknown directive @bogus."]]);
    expect(errors("@")).toEqual([[1, "A directive needs a name after @."]]);
  });
});

describe("example pipelines", () => {
  const set = new PipelineSet(EXAMPLES);

  it("load without errors", () => {
    expect(set.errors).toEqual([]);
  });

  it("parse proto romanize", () => {
    const steps = set.get("romanize")!.steps;
    expect(steps.map((s) => s.action.kind)).toEqual(["table", "table", "rule", "table", "rule", "unicode"]);
    expect(show(steps[0].action)).toMatchObject({ regex: "/(?:tsʰ|cʰ|pʰ|tʰ|kʰ|sʰ|ts|c|p|t|k|ɲ|ç|ɛ|ɔ)/g" });
  });
});
