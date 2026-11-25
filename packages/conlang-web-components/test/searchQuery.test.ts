import { describe, expect, it } from "vitest";

import { parseQuery, QueryTerm } from "../src/site/searchQuery";

const KEYWORDS = new Set(["lemma", "l", "part", "has"]);

function parse(query: string): QueryTerm[] {
  return parseQuery(query, (name) => KEYWORDS.has(name));
}

function term(value: string, fields: Partial<QueryTerm> = {}): QueryTerm {
  return { negated: false, keyword: null, exact: false, form: "word", value, text: value, ...fields };
}

describe("parseQuery", () => {
  it("splits words at spaces", () => {
    expect(parse("  sol \t ring ")).toEqual([term("sol"), term("ring")]);
  });

  it("reads a phrase, collapsing spaces", () => {
    expect(parse('"to  be" x')).toEqual([term("to be", { form: "phrase", text: '"to  be"' }), term("x")]);
  });

  it("reads transcriptions, which can contain spaces", () => {
    expect(parse("/ŋa ra/ [ŋa]")).toEqual([
      term("ŋa ra", { form: "phonemic", text: "/ŋa ra/" }),
      term("ŋa", { form: "phonetic", text: "[ŋa]" }),
    ]);
  });

  it("opens a transcription only at the start of a term", () => {
    expect(parse("he/she fyn- / fy-")).toEqual([
      term("he/she"),
      term("fyn-"),
      term("fy-", { form: "phonemic", text: "/ fy-" }),
    ]);
  });

  it("runs an unclosed quote or bracket to the end", () => {
    expect(parse('"to be')).toEqual([term("to be", { form: "phrase", text: '"to be' })]);
    expect(parse("[ŋa ra")).toEqual([term("ŋa ra", { form: "phonetic", text: "[ŋa ra" })]);
  });

  it("reads known keywords, ignoring case", () => {
    expect(parse("LEMMA:ŋa p:x part:N")).toEqual([
      term("ŋa", { keyword: "lemma", text: "LEMMA:ŋa" }),
      term("p:x"),
      term("N", { keyword: "part", text: "part:N" }),
    ]);
  });

  it("treats an unknown keyword as text", () => {
    expect(parse("strong: -strong:x")).toEqual([term("strong:"), term("-strong:x")]);
  });

  it("takes a quoted keyword value, but no transcription", () => {
    expect(parse('lemma:"a b" lemma:/x/')).toEqual([
      term("a b", { keyword: "lemma", form: "phrase", text: 'lemma:"a b"' }),
      term("/x/", { keyword: "lemma", text: "lemma:/x/" }),
    ]);
  });

  it("negates only before a keyword, a quote, ! or a bracket", () => {
    expect(parse('-part:N -"x" -!a -/a/ -[a] -ŋa - --a')).toEqual([
      term("N", { negated: true, keyword: "part", text: "-part:N" }),
      term("x", { negated: true, form: "phrase", text: '-"x"' }),
      term("a", { negated: true, exact: true, text: "-!a" }),
      term("a", { negated: true, form: "phonemic", text: "-/a/" }),
      term("a", { negated: true, form: "phonetic", text: "-[a]" }),
      term("-ŋa"),
      term("-"),
      term("--a"),
    ]);
  });

  it("reads ! after a keyword and before any value", () => {
    expect(parse('l:!a !"to be" !/ŋa/ a!b')).toEqual([
      term("a", { keyword: "l", exact: true, text: "l:!a" }),
      term("to be", { exact: true, form: "phrase", text: '!"to be"' }),
      term("ŋa", { exact: true, form: "phonemic", text: "!/ŋa/" }),
      term("a!b"),
    ]);
  });

  it("leaves out terms with nothing to search for", () => {
    expect(parse('part: ! "" // [] -! has:')).toEqual([]);
  });

  it("starts a new term after a closing quote", () => {
    expect(parse('"a"b')).toEqual([term("a", { form: "phrase", text: '"a"' }), term("b")]);
  });
});
