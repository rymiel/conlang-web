import { describe, expect, it, vi } from "vitest";

import { entryPoints, PipelinesConfig, PipelineSet, unescapeText } from "../src/lang/pipeline";
import { EXAMPLES } from "./fixtures/examples";

type Groups = PipelinesConfig["groups"];
type Tables = NonNullable<PipelinesConfig["tables"]>;

const GROUPS: Groups = {
  vowel: "aeiou",
  V: "[{vowel}]",
  voiced: ["dz", "b", "d"],
};

const TABLES: Tables = {
  voicing: {
    columns: ["voiced", "voiceless"],
    rows: [
      ["dz", "ts"],
      ["b", "p"],
      ["d", "t"],
    ],
  },
  tone: {
    columns: ["letter", "mark", "name"],
    rows: [
      ["L", "\\u030C", "low"],
      ["H", "", "high"],
      ["R", "\\u0301", "low"],
    ],
  },
};

function load(pipelines: Record<string, string>, groups: Groups = GROUPS, tables: Tables = TABLES) {
  return new PipelineSet({ groups, tables, pipelines });
}

function parse(source: string, groups: Groups = GROUPS, tables: Tables = TABLES) {
  const set = load({ p: source }, groups, tables);
  return { set, parsed: set.get("p")!, errors: set.errors.map((e) => [e.line, e.message]) };
}

function errors(source: string, groups: Groups = GROUPS, tables: Tables = TABLES) {
  return parse(source, groups, tables).errors;
}

function step(source: string, groups: Groups = GROUPS, tables: Tables = TABLES) {
  const { parsed, errors } = parse(source, groups, tables);
  expect(errors).toEqual([]);
  expect(parsed.steps).toHaveLength(1);
  return parsed.steps[0];
}

function action(source: string, groups: Groups = GROUPS, tables: Tables = TABLES) {
  return step(source, groups, tables).action;
}

function show(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value, (_, v) => (v instanceof RegExp ? String(v) : v)));
}

function groupErrors(groups: Record<string, unknown>, tables: Tables = TABLES) {
  return new PipelineSet({ groups: groups as Groups, tables, pipelines: {} }).errors;
}

function tableErrors(tables: Record<string, unknown>) {
  return new PipelineSet({ groups: {}, tables: tables as Tables, pipelines: {} }).errors;
}

describe("lines", () => {
  it("classifies each line by its first character after trimming", () => {
    const { parsed } = parse("  # a comment  \n\n  a -> b  \n@unicode NFC\r\n");
    expect(parsed.lines).toEqual([
      { kind: "comment", line: 1, text: "a comment" },
      { kind: "blank", line: 2 },
      { kind: "rule", line: 3, rule: { from: "a", to: "b", left: null, right: null }, table: false },
      { kind: "unicode", line: 4, form: "NFC" },
      { kind: "blank", line: 5 },
    ]);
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

describe("string groups", () => {
  it("are substituted as is, recursively", () => {
    expect(show(action("{V} -> x / {vowel} _"))).toMatchObject({ regex: "/(?<=aeiou)[aeiou]/g" });
  });

  it("don't capture quantifiers or escaped braces", () => {
    expect(show(action("{V}{1,2} -> x"))).toMatchObject({ regex: "/[aeiou]{1,2}/g" });
    expect(show(action("a{3} -> x"))).toMatchObject({ regex: "/a{3}/g" });
    expect(show(action("\\{V} -> x"))).toMatchObject({ regex: "/\\{V}/g" });
  });

  it("report an unknown group in a rule", () => {
    expect(errors("{nope} -> x")).toEqual([[1, "Unknown group {nope}."]]);
    expect(errors("a -> b / {nope} _")).toEqual([[1, "Unknown group {nope}."]]);
  });

  it("report an unknown group inside a group", () => {
    expect(groupErrors({ A: "x{nope}" })).toEqual([{ group: "A", message: "Unknown group {nope}." }]);
  });

  it("report a group that refers to itself", () => {
    expect(groupErrors({ A: "{A}" })).toEqual([{ group: "A", message: "{A} refers to itself." }]);
    expect(groupErrors({ A: "{B}", B: "x{A}" })).toEqual([
      { group: "A", message: "{A} refers to itself." },
      { group: "B", message: "{B} refers to itself." },
    ]);
  });

  it("can be nested 20 deep, but no deeper", () => {
    const chain = (length: number) => {
      const names = Array.from(
        { length },
        (_, i) => `g_${String.fromCharCode(97 + (i % 26))}${"z".repeat(Math.floor(i / 26))}`,
      );
      return Object.fromEntries(names.map((n, i) => [n, i + 1 < length ? `{${names[i + 1]}}` : "x"]));
    };
    expect(groupErrors(chain(21))).toEqual([]);
    expect(groupErrors(chain(22))).toEqual([{ group: "g_a", message: "Groups are nested more than 20 deep." }]);
  });

  it("are reported once, and rules using a broken group are skipped silently", () => {
    const { set, parsed } = parse("{A} -> x\n[{B}] -> y\nb -> c", { A: "{A}", B: "[{L}]", L: ["l"] });
    expect(set.errors).toEqual([
      { group: "A", message: "{A} refers to itself." },
      { group: "B", message: "The list group {L} can't be used inside […]." },
    ]);
    expect(parsed.steps.map((s) => s.line)).toEqual([3]);
  });
});

describe("list groups", () => {
  it("become an alternation, longest items first, escaped", () => {
    expect(show(action("{L} -> x", { L: ["a", "a.b", "ab"] }))).toMatchObject({ regex: "/(?:a\\.b|ab|a)/g" });
  });

  it("can be used through a string group", () => {
    expect(show(action("{D}h -> x", { D: "{voiced}", voiced: ["b", "dz"] }))).toMatchObject({ regex: "/(?:dz|b)h/g" });
  });

  it("can't be used inside a character class", () => {
    expect(errors("[{voiced}] -> x")).toEqual([[1, "The list group {voiced} can't be used inside […]."]]);
    expect(errors("[{D}] -> x", { D: "{voiced}", voiced: ["b"] })).toEqual([
      [1, "The list group {voiced} can't be used inside […]."],
    ]);
    expect(groupErrors({ A: "[{L}]", L: ["a"] })).toEqual([
      { group: "A", message: "The list group {L} can't be used inside […]." },
    ]);
  });

  it("can be used after a character class closes", () => {
    expect(show(action("[ab]{voiced} -> x"))).toMatchObject({ regex: "/[ab](?:dz|b|d)/g" });
    expect(show(action("[\\]]{voiced} -> x"))).toMatchObject({ regex: "/[\\]](?:dz|b|d)/g" });
  });

  it("report duplicate items, empty items, no items, and items that aren't strings", () => {
    expect(groupErrors({ L: ["a", "b", "a", "a"] })).toEqual([
      { group: "L", message: '"a" is in the list more than once.' },
    ]);
    expect(groupErrors({ L: ["a", ""] })).toEqual([{ group: "L", message: "The list has an empty item, ∅." }]);
    expect(groupErrors({ L: ["", ""] })).toEqual([{ group: "L", message: "The list has an empty item, ∅." }]);
    expect(groupErrors({ L: [] })).toEqual([{ group: "L", message: "The list has no items." }]);
    expect(groupErrors({ L: ["a", 1] })).toEqual([
      { group: "L", message: "A group must be a string or a list of strings." },
    ]);
  });
});

describe("group names", () => {
  it("allow only letters and _", () => {
    const message = (name: string) => `"${name}" isn't a valid group name. Use letters and _.`;
    expect(groupErrors({ ok_Name: "x" })).toEqual([]);
    expect(groupErrors({ a1: "x" })).toEqual([{ group: "a1", message: message("a1") }]);
    expect(groupErrors({ "a-b": "x" })).toEqual([{ group: "a-b", message: message("a-b") }]);
  });

  it("report a value that isn't a string or a list", () => {
    expect(groupErrors({ A: 3 })).toEqual([{ group: "A", message: "A group must be a string or a list of strings." }]);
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

  it("aren't formed from list groups", () => {
    const groups = { ...GROUPS, voiceless: ["ts", "p", "t"] };
    expect(errors("{voiced} -> {voiceless}", groups)).toEqual([
      [1, "Tables are no longer made from list groups. Make a table, and write {table.a} -> {table.b}."],
    ]);
    expect(parse("{voicing.voiced} -> {voicing.voiceless}").parsed.lines[0]).toMatchObject({ table: true });
    expect(parse("{voicing.voiced} -> x").parsed.lines[0]).toMatchObject({ table: false });
  });
});

describe("columns in a regex", () => {
  it("become an alternation, like a list group", () => {
    expect(show(action("{voicing.voiceless}h -> x"))).toMatchObject({ kind: "rule", regex: "/(?:ts|p|t)h/g" });
  });

  it("may repeat items, but not have empty ones", () => {
    expect(show(action("{tone.name} -> x"))).toMatchObject({ regex: "/(?:high|low)/g" });
    expect(errors("a -> b / {tone.mark} _")).toEqual([
      [1, "The column {tone.mark} has an empty cell, so it can only be used in a table rule."],
    ]);
  });

  it("can be used in string groups and conditions", () => {
    expect(show(action("{D} -> x", { D: "{voicing.voiced}" }))).toMatchObject({ regex: "/(?:dz|b|d)/g" });
    expect(step("@if {voicing.voiced}\na -> b").conditions).toEqual([{ kind: "if", regex: /(?:dz|b|d)/ }]);
    expect(groupErrors({ D: "{nope.a}" })).toEqual([{ group: "D", message: 'There\'s no table called "nope".' }]);
  });

  it("can't be used inside a character class", () => {
    expect(errors("[{voicing.voiced}] -> x")).toEqual([[1, "The column {voicing.voiced} can't be used inside […]."]]);
  });
});

describe("the tables key", () => {
  it("reports errors on the table", () => {
    expect(
      tableErrors({
        "a-b": { columns: ["x"], rows: [["1"]] },
        empty: { columns: [], rows: [] },
        twice: { columns: ["x", "x"], rows: [["1", "2"]] },
        badName: { columns: ["x1"], rows: [["1"]] },
        short: { columns: ["x", "y"], rows: [["1", "2"], ["1"]] },
        notObject: "x",
        extra: { columns: ["x"], rows: [["1"]], row: [] },
        columns: { columns: "x", rows: [["1"]] },
        rows: { columns: ["x"], rows: ["1"] },
        escape: { columns: ["x"], rows: [["\\u03"]] },
      }),
    ).toEqual([
      { table: "a-b", message: '"a-b" isn\'t a valid table name. Use letters and _.' },
      { table: "empty", message: "The table has no columns." },
      { table: "empty", message: "The table has no rows." },
      { table: "twice", message: 'There\'s more than one column called "x".' },
      { table: "badName", message: '"x1" isn\'t a valid column name. Use letters and _.' },
      { table: "short", message: "Row 2 has 1 cell, but there are 2 columns." },
      { table: "notObject", message: "A table must be an object." },
      { table: "extra", message: 'Unknown field "row".' },
      { table: "columns", message: '"columns" must be a list of names.' },
      { table: "rows", message: '"rows" must be a list of rows, each a list of strings.' },
      { table: "escape", message: 'Row 1: In "\\u03", "\\u" must be followed by four hex digits.' },
    ]);
  });

  it("skips rules that use a table with errors, without another error", () => {
    const tables = { t: { columns: ["a", "b"], rows: [["x"]] } };
    const { set, parsed } = parse("{t.a} -> {t.b}\n{t.a} -> y\nb -> c", GROUPS, tables);
    expect(set.errors).toEqual([{ table: "t", message: "Row 1 has 1 cell, but there are 2 columns." }]);
    expect(parsed.steps.map((s) => s.line)).toEqual([3]);
  });

  it("has a namespace apart from groups", () => {
    expect(action("{voicing} -> x", { voicing: "v" })).toMatchObject({ kind: "rule", from: "{voicing}" });
  });
});

describe("escapes", () => {
  it("are \\u and four hex digits, and nothing else", () => {
    expect(unescapeText("a\\u030Cb\\u00e9")).toBe("a\u030cb\u00e9");
    expect(unescapeText("a\\b\\\\u0041")).toBe("a\\b\\A");
    expect(unescapeText("\\u03")).toBeNull();
    expect(unescapeText("\\u{30C}")).toBeNull();
  });

  it("work in to", () => {
    expect(action("a -> \\u0301$&")).toMatchObject({ to: "\u0301$&" });
    expect(action("a -> \\u2205")).toMatchObject({ to: "∅" });
    expect(errors("a -> \\u12")).toEqual([[1, 'In "\\u12", "\\u" must be followed by four hex digits.']]);
  });

  it("work in list group items and table cells", () => {
    expect(show(action("{L} -> x", { L: ["\\u0061b"] }))).toMatchObject({ regex: "/(?:ab)/g" });
    expect(groupErrors({ L: ["a", "\\u0061"] })).toEqual([
      { group: "L", message: '"a" is in the list more than once.' },
    ]);
    expect(groupErrors({ L: ["\\u61"] })).toEqual([
      { group: "L", message: 'In "\\u61", "\\u" must be followed by four hex digits.' },
    ]);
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

describe("the pipeline set", () => {
  it("collects errors from every pipeline, with their names", () => {
    const set = load({ a: "x->y", b: "@bogus" });
    expect(set.errors).toEqual([
      { pipeline: "a", line: 1, message: 'A rule needs " -> ", with a space on each side.' },
      { pipeline: "b", line: 1, message: "Unknown directive @bogus." },
    ]);
  });

  it("checks pipeline names and sources", () => {
    const set = new PipelineSet({ groups: {}, pipelines: { "a-b": "", c: 3 as unknown as string } });
    expect(set.errors).toEqual([
      { pipeline: "a-b", message: '"a-b" isn\'t a valid pipeline name. Use letters, digits and _.' },
      { pipeline: "c", message: "A pipeline's source must be a string." },
    ]);
    expect(set.has("a-b")).toBe(true);
    expect(set.has("c")).toBe(false);
  });

  it("lists the flags that @flag lines use, sorted, once each", () => {
    const set = load({ a: "@flag x\n@flag !beta\na -> b", b: "@flag !x\n@flag alpha\nc -> d\n@flag a-b\nx -> y" });
    expect(set.flags).toEqual(["alpha", "beta", "x"]);
  });

  it("gives each pipeline's parsed lines and steps", () => {
    const set = load({ a: "x -> y" });
    expect(set.has("a")).toBe(true);
    expect(set.has("b")).toBe(false);
    expect(set.get("a")!.steps).toHaveLength(1);
    expect(set.get("b")).toBeUndefined();
  });
});

describe("reach", () => {
  it("follows calls through every depth, once each, including recursion", () => {
    const set = load({ p: "@call q\n@call r", q: "@call r\n@call q", r: "@call s", s: "", t: "@call p" });
    expect([...set.reach("p")].sort()).toEqual(["q", "r", "s"]);
    expect([...set.reach("q")].sort()).toEqual(["q", "r", "s"]);
    expect([...set.reach("s")]).toEqual([]);
    expect([...set.reach("nowhere")]).toEqual([]);
  });
});

describe("entry points", () => {
  const list = (set: PipelineSet, declared: readonly string[] = []) =>
    entryPoints(set, declared).map((e) => [e.name, e.sources]);

  it("follow the config order, and skip declared names that don't exist", () => {
    const set = load({ b: "", a: "" });
    expect(list(set, ["a", "b", "nowhere"])).toEqual([
      ["b", ["declared"]],
      ["a", ["declared"]],
    ]);
  });

  it("include check inputs, even when a declared one calls them", () => {
    const set = new PipelineSet({
      groups: {},
      pipelines: { initialize: "@call prepare", prepare: "" },
      checks: { spelling: { input: "prepare", forbid: "x", message: "m" } },
    });
    expect(list(set, ["initialize"])).toEqual([
      ["initialize", ["declared"]],
      ["prepare", ["check"]],
    ]);
  });

  it("add the unreached pipelines that nothing unreached calls", () => {
    const set = load({ marked: "", normalize: "@call marked", phonemic: "", new: "@call new" });
    expect(list(set, ["phonemic"])).toEqual([
      ["normalize", ["unreached"]],
      ["phonemic", ["declared"]],
      ["new", ["unreached"]],
    ]);
  });

  it("take the first pipeline of an unreached cycle, not one it calls", () => {
    const set = load({ d: "", a: "@call b\n@call d", b: "@call a" });
    expect(list(set)).toEqual([["a", ["unreached"]]]);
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
    ).toEqual([
      ["normalize", ["declared"]],
      ["phonemic", ["declared"]],
      ["phonetic", ["declared"]],
      ["nonsyllabic", ["check"]],
    ]);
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
    ).toEqual([
      ["phonemic", ["declared"]],
      ["phonetic", ["declared"]],
      ["prepare", ["check"]],
      ["unmarked", ["check"]],
    ]);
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
    ).toEqual([
      ["phonemic", ["declared"]],
      ["romanize", ["declared"]],
      ["phonetic", ["declared"]],
      ["prepare", ["check"]],
    ]);
  });
});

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
      ["both", 'A check needs exactly one of "require", "forbid" and "syllable".'],
      ["neither", 'A check needs exactly one of "require", "forbid" and "syllable".'],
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
      ["both", 'A check needs exactly one of "require", "forbid" and "syllable".'],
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
    expect(set.get("p")!.lines).toEqual([{ kind: "syllabify", line: 1, check: "s" }]);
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

describe("group regexes", () => {
  it("expands a group, or gives null for one that's missing or broken", () => {
    const set = new PipelineSet({ groups: { ...GROUPS, bad: "{nope}" }, pipelines: {} });
    expect(set.groupRegex("V")).toEqual(/[aeiou]/);
    expect(set.groupRegex("voiced")).toEqual(/(?:dz|b|d)/);
    expect(set.groupRegex("nope")).toBeNull();
    expect(set.groupRegex("bad")).toBeNull();
  });
});

describe("example pipelines", () => {
  const set = new PipelineSet(EXAMPLES);

  it("load without errors", () => {
    expect(set.errors).toEqual([]);
  });

  it("parse Solerian normalize", () => {
    expect(set.get("normalize")!.steps.map((s) => s.action.kind)).toEqual(["table", "call", "table"]);
    expect(show(set.get("normalize_marked")!.steps)).toEqual([
      expect.objectContaining({ line: 3, position: "first", conditions: [{ kind: "unless", regex: "/[àeiouy]/" }] }),
      expect.objectContaining({
        line: 7,
        position: null,
        conditions: [
          { kind: "if", regex: "/'/" },
          { kind: "if", regex: "/^[^àeiouy]*[àeiouy][^àeiouy]*$/" },
        ],
      }),
      expect.objectContaining({
        line: 12,
        position: "first",
        action: expect.objectContaining({ from: "", to: "'", regex: "/(?<=[àeiouy])/g" }),
      }),
    ]);
  });

  it("parse proto romanize", () => {
    const steps = set.get("romanize")!.steps;
    expect(steps.map((s) => s.action.kind)).toEqual(["table", "table", "rule", "table", "rule", "unicode"]);
    expect(show(steps[0].action)).toMatchObject({ regex: "/(?:tsʰ|cʰ|pʰ|tʰ|kʰ|sʰ|ts|c|p|t|k|ɲ|ç|ɛ|ɔ)/g" });
  });
});
