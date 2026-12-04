import { describe, expect, it } from "vitest";

import { unescapeText } from "../../src/lang/pipeline/groups";
import { PipelineSet } from "../../src/lang/pipeline/set";
import { action, errors, Groups, GROUPS, parse, show, step, Tables, TABLES } from "./helpers";

function groupErrors(groups: Record<string, unknown>, tables: Tables = TABLES) {
  return new PipelineSet({ groups: groups as Groups, tables, pipelines: {} }).errors;
}

function tableErrors(tables: Record<string, unknown>) {
  return new PipelineSet({ groups: {}, tables: tables as Tables, pipelines: {} }).errors;
}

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

describe("group regexes", () => {
  it("expands a group, or gives null for one that's missing or broken", () => {
    const set = new PipelineSet({ groups: { ...GROUPS, bad: "{nope}" }, pipelines: {} });
    expect(set.groupRegex("V")).toEqual(/[aeiou]/);
    expect(set.groupRegex("voiced")).toEqual(/(?:dz|b|d)/);
    expect(set.groupRegex("nope")).toBeNull();
    expect(set.groupRegex("bad")).toBeNull();
  });
});
