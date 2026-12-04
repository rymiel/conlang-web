import { describe, expect, it } from "vitest";

import { tokenizeLine } from "../../src/lang/pipeline/tokens";

function show(line: string): [string, string][] {
  return tokenizeLine(line).map((t) => [t.type, line.slice(t.from, t.to)]);
}

describe("tokenizeLine", () => {
  it("leaves blank lines and plain text alone", () => {
    expect(show("")).toEqual([]);
    expect(show("   ")).toEqual([]);
    expect(show("abc -> def")).toEqual([["arrow", "->"]]);
  });

  it("marks a whole comment", () => {
    expect(show("  # a -> b {x}")).toEqual([["comment", "# a -> b {x}"]]);
  });

  it("splits a rule with a context", () => {
    expect(show("a -> b / c _ d")).toEqual([
      ["arrow", "->"],
      ["slash", "/"],
      ["focus", "_"],
    ]);
    expect(show("a -> b / _")).toEqual([
      ["arrow", "->"],
      ["slash", "/"],
      ["focus", "_"],
    ]);
  });

  it("marks ∅ only as a whole from or to", () => {
    expect(show("∅ -> j / i _")).toEqual([
      ["empty", "∅"],
      ["arrow", "->"],
      ["slash", "/"],
      ["focus", "_"],
    ]);
    expect(show("x -> ∅")).toEqual([
      ["arrow", "->"],
      ["empty", "∅"],
    ]);
    expect(show("[∅] -> x")).toEqual([
      ["class", "["],
      ["class", "]"],
      ["arrow", "->"],
    ]);
  });

  it("marks group and column references", () => {
    expect(show("{vowel}{tone.mark} -> x")).toEqual([
      ["reference", "{vowel}"],
      ["brace", "{"],
      ["group", "vowel"],
      ["brace", "}"],
      ["reference", "{tone.mark}"],
      ["brace", "{"],
      ["table", "tone"],
      ["dot", "."],
      ["column", "mark"],
      ["brace", "}"],
      ["arrow", "->"],
    ]);
  });

  it("marks references in to only when they are the whole of it", () => {
    expect(show("{v.a} -> {v.b}")).toEqual([
      ["reference", "{v.a}"],
      ["brace", "{"],
      ["table", "v"],
      ["dot", "."],
      ["column", "a"],
      ["brace", "}"],
      ["arrow", "->"],
      ["reference", "{v.b}"],
      ["brace", "{"],
      ["table", "v"],
      ["dot", "."],
      ["column", "b"],
      ["brace", "}"],
    ]);
    expect(show("a -> {x}y")).toEqual([["arrow", "->"]]);
  });

  it("marks regex syntax", () => {
    expect(show("(?:a|b)+[^c]{2,3}.$ -> x")).toEqual([
      ["paren", "(?:"],
      ["alternation", "|"],
      ["paren", ")"],
      ["quantifier", "+"],
      ["class", "[^"],
      ["class", "]"],
      ["quantifier", "{2,3}"],
      ["anchor", "."],
      ["anchor", "$"],
      ["arrow", "->"],
    ]);
    expect(show("(?<=a)(?<n>b) -> x")).toEqual([
      ["paren", "(?<="],
      ["paren", ")"],
      ["paren", "(?<n>"],
      ["paren", ")"],
      ["arrow", "->"],
    ]);
  });

  it("treats quantifier-like text inside a class as literal, but not references", () => {
    expect(show("[a{v}.*] -> x")).toEqual([
      ["class", "["],
      ["reference", "{v}"],
      ["brace", "{"],
      ["group", "v"],
      ["brace", "}"],
      ["class", "]"],
      ["arrow", "->"],
    ]);
  });

  it("marks escapes, which hide what follows them", () => {
    expect(show("\\#\\u0301\\{x} -> \\u0301\\uZZ")).toEqual([
      ["escape", "\\#"],
      ["escape", "\\u0301"],
      ["escape", "\\{"],
      ["arrow", "->"],
      ["escape", "\\u0301"],
      ["bad-escape", "\\u"],
    ]);
  });

  it("marks substitutions in to", () => {
    expect(show("(a)(b) -> $2$1$&$<n>$$x")).toEqual([
      ["paren", "("],
      ["paren", ")"],
      ["paren", "("],
      ["paren", ")"],
      ["arrow", "->"],
      ["substitution", "$2"],
      ["substitution", "$1"],
      ["substitution", "$&"],
      ["substitution", "$<n>"],
      ["substitution", "$$"],
    ]);
  });

  it("highlights a line without an arrow as a regex", () => {
    expect(show("{v}+")).toEqual([
      ["reference", "{v}"],
      ["brace", "{"],
      ["group", "v"],
      ["brace", "}"],
      ["quantifier", "+"],
    ]);
  });

  it("marks directives by kind, with their values", () => {
    expect(show("@first")).toEqual([["modifier", "@first"]]);
    expect(show("@flag !stress")).toEqual([
      ["modifier", "@flag"],
      ["negation", "!"],
      ["flag", "stress"],
    ]);
    expect(show("@if ^{v}$")).toEqual([
      ["modifier", "@if"],
      ["anchor", "^"],
      ["reference", "{v}"],
      ["brace", "{"],
      ["group", "v"],
      ["brace", "}"],
      ["anchor", "$"],
    ]);
    expect(show("  @call  normalize")).toEqual([
      ["step", "@call"],
      ["pipeline", "normalize"],
    ]);
    expect(show("@syllabify syllables")).toEqual([
      ["step", "@syllabify"],
      ["check", "syllables"],
    ]);
    expect(show("@unicode NFD")).toEqual([
      ["step", "@unicode"],
      ["form", "NFD"],
    ]);
    expect(show("@bogus x")).toEqual([["unknown-directive", "@bogus"]]);
  });
});
