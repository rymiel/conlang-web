import { describe, expect, it, vi } from "vitest";

import { PipelinesConfig } from "../../src/lang/pipeline/config";
import { Flags, MAX_CALL_DEPTH, MAX_STEPS, PipelineRunError } from "../../src/lang/pipeline/run";
import { PipelineSet } from "../../src/lang/pipeline/set";
import { EXAMPLES } from "./examples";

type Groups = PipelinesConfig["groups"];
type Tables = NonNullable<PipelinesConfig["tables"]>;

function load(pipelines: Record<string, string>, groups: Groups = {}, tables: Tables = {}) {
  const set = new PipelineSet({ groups, tables, pipelines });
  expect(set.errors).toEqual([]);
  return set;
}

function run(source: string, word: string, groups: Groups = {}, flags: Flags = {}, tables: Tables = {}) {
  return load({ p: source }, groups, tables).run("p", word, flags);
}

function runError(pipelines: Record<string, string>, word: string): PipelineRunError {
  const set = load(pipelines);
  try {
    set.run("p", word);
  } catch (err) {
    if (err instanceof PipelineRunError) return err;
    throw err;
  }
  throw new Error("The pipeline didn't fail");
}

describe("rules", () => {
  it("replace every match, left to right, without overlapping", () => {
    expect(run("a -> x", "banana")).toBe("bxnxnx");
    expect(run("aa -> x", "aaa")).toBe("xa");
  });

  it("run in order, each on the previous step's result", () => {
    expect(run("a -> b\nb -> c", "ab")).toBe("cc");
  });

  it("see the string as it was before the step in their lookbehinds", () => {
    expect(run("a -> b / b _", "baa")).toBe("bba");
    expect(run("a -> b / _ a", "aaa")).toBe("bba");
  });

  it("number capture groups in the left context before those in from", () => {
    expect(run("(c) -> $2$1 / (x) _", "xc")).toBe("xcx");
    expect(run("(c) -> [$1] / (x) _", "xc")).toBe("x[x]");
  });

  it("expand replacement patterns", () => {
    expect(run("(a)(b) -> $2$1", "abab")).toBe("baba");
    expect(run("(?<v>[ei]) -> $<v>$<v>", "tie")).toBe("tiiee");
    expect(run("b -> [$&]", "abc")).toBe("a[b]c");
    expect(run("a -> $$", "ba")).toBe("b$");
  });

  it("insert with ∅ and delete with ∅", () => {
    expect(run("∅ -> j / i _ a", "ia")).toBe("ija");
    expect(run("h -> ∅", "aha")).toBe("aa");
    expect(run("∅ -> -", "ab")).toBe("-a-b-");
  });

  it("leave a word with no match unchanged", () => {
    expect(run("x -> y", "abc")).toBe("abc");
  });

  it("expand groups", () => {
    expect(run("{V} -> ∅ / {V} _", "baoe", { vowel: "aeiou", V: "[{vowel}]" })).toBe("ba");
    expect(run("{D} -> T", "dzad", { D: ["d", "dz"] })).toBe("TaT");
  });
});

describe("@first and @last", () => {
  it("replace only the first or the last match", () => {
    expect(run("@first\na -> x", "banana")).toBe("bxnana");
    expect(run("@last\na -> x", "banana")).toBe("bananx");
  });

  it("choose from the matches a plain rule would replace", () => {
    expect(run("@last\naa -> x", "aaa")).toBe("xa");
    expect(run("@first\naa -> x", "aaa")).toBe("xa");
    expect(run("@last\naa -> x", "aaaa")).toBe("aax");
  });

  it("expand replacement patterns, with $` and $' seeing the whole string", () => {
    expect(run("@last\n(b)(c) -> $2$1", "abcabc")).toBe("abcacb");
    expect(run("@last\nb -> [$`|$']", "abcabc")).toBe("abca[abca|c]c");
    expect(run("@first\nb -> [$`|$']", "abcabc")).toBe("a[a|cabc]cabc");
  });

  it("respect contexts", () => {
    expect(run("@last\na -> A / x _", "xayxaya")).toBe("xayxAya");
    expect(run("@first\na -> A / _ y", "axayay")).toBe("axAyay");
  });

  it("work with empty matches", () => {
    expect(run("@first\n∅ -> ' / [ae] _", "bae")).toBe("ba'e");
    expect(run("@last\n∅ -> ' / [ae] _", "bae")).toBe("bae'");
    expect(run("@last\n∅ -> -", "ab")).toBe("ab-");
  });

  it("leave a word with no match unchanged", () => {
    expect(run("@first\nx -> y", "abc")).toBe("abc");
    expect(run("@last\nx -> y", "abc")).toBe("abc");
  });

  it("can run again on the same rule", () => {
    const set = load({ p: "@last\na -> x" });
    expect(set.run("p", "aa")).toBe("ax");
    expect(set.run("p", "aaaa")).toBe("aaax");
    expect(set.run("p", "a")).toBe("x");
  });
});

describe("tables", () => {
  const tables: Tables = {
    lenition: {
      columns: ["plain", "lenited"],
      rows: [
        ["pʰ", "p"],
        ["p", "b"],
        ["b", "m"],
      ],
    },
    voicing: {
      columns: ["voiced", "voiceless"],
      rows: [
        ["dz", "ts"],
        ["d", "t"],
      ],
    },
    tone: {
      columns: ["letter", "mark"],
      rows: [
        ["L", "\\u030C"],
        ["H", ""],
      ],
    },
    many: {
      columns: ["spelling", "sound"],
      rows: [
        ["y", "ɨ"],
        ["ý", "ɨ"],
      ],
    },
    dollar: { columns: ["a", "b"], rows: [["x", "$&$&"]] },
  };
  const table = (source: string, word: string) => run(source, word, {}, {}, tables);

  it("replace everything in one pass, so an output is never matched again", () => {
    expect(table("{lenition.plain} -> {lenition.lenited}", "pʰapab")).toBe("pabam");
  });

  it("try longer items first", () => {
    expect(table("{voicing.voiced} -> {voicing.voiceless}", "dzad")).toBe("tsat");
  });

  it("work in reverse", () => {
    expect(table("{voicing.voiceless} -> {voicing.voiced}", "tsat")).toBe("dzad");
  });

  it("delete a match whose cell on the to side is empty, and unescape cells", () => {
    expect(table("{tone.letter} -> {tone.mark}", "aLaH").normalize("NFC")).toBe("ǎa");
  });

  it("insert the to cell of an empty from cell where no other cell matches", () => {
    const marks = "{tone.mark} -> {tone.letter} / [aeiou] _ (?![aeiou])";
    expect(table(marks, "taamǎ".normalize("NFD"))).toBe("taaHmaL");
    expect(table("{tone.letter} -> {tone.mark}", "taaHmaL").normalize("NFC")).toBe("taamǎ");
  });

  it("can insert for an empty from cell right after a longer match, if the context allows", () => {
    expect(table("{tone.mark} -> {tone.letter}", "ǎ".normalize("NFD"))).toBe("HaLH");
  });

  it("can map many items to one", () => {
    expect(table("{many.spelling} -> {many.sound}", "yý")).toBe("ɨɨ");
  });

  it("don't expand replacement patterns", () => {
    expect(table("{dollar.a} -> {dollar.b}", "xy")).toBe("$&$&y");
  });

  it("take contexts, @first and @last", () => {
    expect(table("{voicing.voiced} -> {voicing.voiceless} / _ $", "dzad")).toBe("dzat");
    expect(table("@first\n{voicing.voiced} -> {voicing.voiceless}", "dzad")).toBe("tsad");
    expect(table("@last\n{voicing.voiced} -> {voicing.voiceless}", "dzad")).toBe("dzat");
  });
});

describe("escapes in to", () => {
  it("are unescaped before replacement patterns are read", () => {
    expect(run("(a) -> $1\\u0301", "ba").normalize("NFC")).toBe("bá");
    expect(run("(a) -> [\\u00241]", "ba")).toBe("b[a]");
  });
});

describe("conditions", () => {
  it("@if and @unless search the whole string", () => {
    expect(run("@if b\na -> x", "abc")).toBe("xbc");
    expect(run("@if q\na -> x", "abc")).toBe("abc");
    expect(run("@unless b\na -> x", "abc")).toBe("abc");
    expect(run("@unless q\na -> x", "abc")).toBe("xbc");
  });

  it("test the string as it is when the step is reached", () => {
    expect(run("a -> b\n@if a\nb -> c", "a")).toBe("b");
    expect(run("a -> b\n@if b\nb -> c", "a")).toBe("c");
  });

  it("expand groups", () => {
    expect(run("@if ^{C}+$\n∅ -> a / ^ _", "tk", { C: "[^aeiou]" })).toBe("atk");
  });

  it("@flag tests whether a flag is set", () => {
    const set = load({ p: "@flag x\na -> X\n@flag !x\nb -> B" });
    expect(set.run("p", "ab", { x: true })).toBe("Xb");
    expect(set.run("p", "ab", { x: false })).toBe("aB");
    expect(set.run("p", "ab", {})).toBe("aB");
  });

  it("all have to hold", () => {
    const set = load({ p: "@flag x\n@if a\n@unless c\na -> X" });
    expect(set.run("p", "ab", { x: true })).toBe("Xb");
    expect(set.run("p", "ab", {})).toBe("ab");
    expect(set.run("p", "abc", { x: true })).toBe("abc");
    expect(set.run("p", "b", { x: true })).toBe("b");
  });

  it("apply only to the step after them", () => {
    expect(run("@if q\na -> x\na -> y", "a")).toBe("y");
  });

  it("can be used again after a test with a match", () => {
    const set = load({ p: "@if a\na -> x" });
    expect(set.run("p", "a")).toBe("x");
    expect(set.run("p", "a")).toBe("x");
  });
});

describe("calls", () => {
  it("run another pipeline and continue with its result", () => {
    expect(load({ p: "a -> b\n@call q\nc -> d", q: "b -> c" }).run("p", "a")).toBe("d");
  });

  it("can take conditions", () => {
    const set = load({ p: "@flag x\n@call q", q: "a -> b" });
    expect(set.run("p", "a", { x: true })).toBe("b");
    expect(set.run("p", "a")).toBe("a");
  });

  it("can recurse", () => {
    expect(run("@first\n[a-z] -> ∅\n@if [a-z]\n@call p", "abc")).toBe("");
    expect(run("@first\na -> b\n@if a\n@call p", "aaa")).toBe("bbb");
  });

  it("pass flags along", () => {
    expect(load({ p: "@call q", q: "@flag x\na -> b" }).run("p", "a", { x: true })).toBe("b");
  });
});

describe("recorded calls", () => {
  it("record every call to the step, changed or not, with the caller's result", () => {
    const set = load({ p: "@call q\na -> b\n@call q", q: "b -> c" });
    expect(set.calls("p", "q", "a")).toEqual({
      result: "c",
      calls: [
        { input: "a", output: "a", steps: [] },
        { input: "b", output: "c", steps: [{ pipeline: "q", line: 1, result: "c" }] },
      ],
    });
  });

  it("skip calls whose conditions don't hold", () => {
    const set = load({ p: "@flag x\n@call q\n@call q", q: "a -> b" });
    expect(set.calls("p", "q", "a").calls).toHaveLength(1);
    expect(set.calls("p", "q", "a", { x: true }).calls).toHaveLength(2);
  });

  it("find the step at any depth, with the steps of its own calls", () => {
    const set = load({ p: "@call q", q: "a -> b\n@call r", r: "@call s", s: "b -> c" });
    expect(set.calls("p", "r", "a")).toEqual({
      result: "c",
      calls: [
        {
          input: "b",
          output: "c",
          steps: [{ pipeline: "r", line: 1, result: "c", calls: [{ pipeline: "s", line: 1, result: "c" }] }],
        },
      ],
    });
  });

  it("record recursive calls in the order they start", () => {
    const set = load({ p: "@call q", q: "@first\na -> b\n@if a\n@call q" });
    expect(set.calls("p", "q", "aa").calls.map((c) => [c.input, c.output])).toEqual([
      ["aa", "bb"],
      ["ba", "bb"],
    ]);
  });

  it("don't record the run of the caller itself", () => {
    expect(load({ p: "a -> b" }).calls("p", "p", "a")).toEqual({ result: "b", calls: [] });
  });
});

describe("@unicode", () => {
  it("normalizes the string", () => {
    expect(run("@unicode NFD", "á")).toBe("a\u0301");
    expect(run("@unicode NFC", "a\u0301")).toBe("á");
    expect(run("@unicode NFKC", "\ufb01")).toBe("fi");
    expect(run("@unicode NFKD", "\u01c6")).toBe("dz\u030c");
  });
});

describe("@lowercase", () => {
  it("lowercases the string", () => {
    expect(run("@lowercase", "A")).toBe("a");
    expect(run("@lowercase", "\u0130")).toBe("i\u0307");
  });
});

describe("limits", () => {
  it(`allow ${MAX_STEPS} steps, counting every step reached`, () => {
    expect(run(Array(MAX_STEPS).fill("@if q\na -> b").join("\n"), "a")).toBe("a");
  });

  it("count steps whose conditions don't hold", () => {
    const err = runError(
      {
        p: Array(MAX_STEPS + 1)
          .fill("@if q\na -> b")
          .join("\n"),
      },
      "a",
    );
    expect(err.message).toBe(`More than ${MAX_STEPS} steps ran.`);
    expect(err.callStack).toEqual([{ pipeline: "p", line: 2 * MAX_STEPS + 2 }]);
  });

  it(`stop after ${MAX_STEPS} steps, with the call stack`, () => {
    const err = runError(
      {
        p: "@call q\n@call q",
        q: Array(MAX_STEPS - 3)
          .fill("x -> y")
          .join("\n"),
      },
      "a",
    );
    expect(err.message).toBe(`More than ${MAX_STEPS} steps ran.`);
    expect(err.callStack).toEqual([
      { pipeline: "p", line: 2 },
      { pipeline: "q", line: 2 },
    ]);
  });

  it(`stop calls nested more than ${MAX_CALL_DEPTH} deep, with the call stack`, () => {
    const err = runError({ p: "a -> a\n@call q", q: "@call q" }, "a");
    expect(err.message).toBe(`Calls are nested more than ${MAX_CALL_DEPTH} deep.`);
    expect(err.callStack).toHaveLength(MAX_CALL_DEPTH + 1);
    expect(err.callStack.slice(0, 3)).toEqual([
      { pipeline: "p", line: 2 },
      { pipeline: "q", line: 1 },
      { pipeline: "q", line: 1 },
    ]);
  });

  it("count steps per run, not per pipeline set", () => {
    const set = load({ p: Array(MAX_STEPS).fill("a -> b").join("\n") });
    expect(set.run("p", "a")).toBe("b");
    expect(set.run("p", "a")).toBe("b");
  });
});

describe("running", () => {
  it("refuses while the pipelines have errors", () => {
    const set = new PipelineSet({ groups: {}, pipelines: { p: "a -> b", q: "@bogus" } });
    expect(() => set.run("p", "a")).toThrow("The pipelines can't run while they have errors.");
    expect(() => set.trace("p", "a")).toThrow("The pipelines can't run while they have errors.");
  });

  it("refuses a pipeline that doesn't exist", () => {
    expect(() => load({}).run("p", "a")).toThrow('There\'s no pipeline called "p".');
  });
});

describe("traces", () => {
  it("record each step that changed the string", () => {
    const set = load({ p: "# c\na -> b\nx -> y\n\nb -> c" });
    expect(set.trace("p", "a")).toEqual({
      result: "c",
      steps: [
        { pipeline: "p", line: 2, result: "b" },
        { pipeline: "p", line: 5, result: "c" },
      ],
    });
  });

  it("skip steps whose conditions don't hold", () => {
    expect(load({ p: "@if q\na -> b" }).trace("p", "a")).toEqual({ result: "a", steps: [] });
  });

  it("nest the steps of a call under it", () => {
    const set = load({ p: "a -> b\n@call q\n@call r", q: "x -> y\nb -> c\n@call r", r: "c -> d" });
    expect(set.trace("p", "a")).toEqual({
      result: "d",
      steps: [
        { pipeline: "p", line: 1, result: "b" },
        {
          pipeline: "p",
          line: 2,
          result: "d",
          calls: [
            { pipeline: "q", line: 2, result: "c" },
            { pipeline: "q", line: 3, result: "d", calls: [{ pipeline: "r", line: 1, result: "d" }] },
          ],
        },
      ],
    });
  });

  it("give the same result as running", () => {
    const set = load({ p: "@first\n[a-z] -> ∅\n@if [a-z]\n@call p" });
    expect(set.trace("p", "abc").result).toBe(set.run("p", "abc"));
  });
});

describe("example pipelines", () => {
  const set = new PipelineSet(EXAMPLES);

  it.each([
    ["tat", "tàt"],
    ["tàt", "tàt"],
    ["teti", "téti"],
    ["tetí", "tetí"],
    ["tí", "ti"],
    ["tá", "tà"],
    ["sà", "sà"],
  ])("Solerian normalize: %s → %s", (input, output) => {
    expect(set.run("normalize", input)).toBe(output);
  });

  it("proto devoicing", () => {
    expect(set.run("devoicing", "dzabɣ")).toBe("tsapx");
  });

  it.each([
    ["pʰa", "pa"],
    ["pa", "ba"],
    ["paH.tsʰaL", "bacǎ"],
    ["tad", "dat"],
    ["teLe", "děe"],
    ["tʰɛR", "tée"],
  ])("proto romanize: %s → %s", (input, output) => {
    expect(set.run("romanize", input)).toBe(output);
  });
});

describe("transform", () => {
  const config = (p = "a -> b") => new PipelineSet({ groups: {}, pipelines: { p } });

  it("runs the pipeline", () => {
    expect(config().transform("p")("aa")).toBe("bb");
  });

  it("passes flags to the pipeline", () => {
    const run = config("@flag f\na -> b").transform("p");
    expect(run("aa", { f: true })).toBe("bb");
    expect(run("aa")).toBe("aa");
  });

  it("leaves the word unchanged when the pipeline doesn't exist", () => {
    expect(config().transform("q")("aa")).toBe("aa");
  });

  it("leaves the word unchanged when the set has errors", () => {
    const set = config("a ->");
    expect(set.errors).not.toEqual([]);
    expect(set.transform("p")("aa")).toBe("aa");
  });

  it("leaves the word unchanged when the pipeline fails on it", () => {
    const run = config("@if x\n@call p\na -> b").transform("p");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(run("xa")).toBe("xa");
    expect(error).toHaveBeenCalledOnce();
    expect(run("aa")).toBe("bb");
  });
});
