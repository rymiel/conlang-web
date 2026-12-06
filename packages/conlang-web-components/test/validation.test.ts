import { describe, expect, it } from "vitest";

import { createTransformConfig, KNOWN_PIPELINES } from "../src/site/transform";
import { ValidationCandidate } from "../src/site/types";
import { validate } from "../src/site/validation";

const lang = createTransformConfig(KNOWN_PIPELINES)({
  pipelines: {
    groups: {},
    pipelines: { strip: "@flag !keep\nh -> ∅" },
    checks: {
      vowel: { require: ".*[aeiou].*", message: "no vowel" },
      double: { forbid: "(.)\\1", message: "double letter" },
      plain: { input: "strip", unchanged: true, message: "has h" },
    },
    flags: { N: ["keep"] },
  },
});

const candidate = (word: string, part?: string): ValidationCandidate => ({
  key: `${word} ${part}`,
  label: `"${word}"`,
  word,
  ...(part !== undefined && { entry: { lemma: word, part } }),
});

describe("validate", () => {
  it("checks each word, and lists a candidate's failures together, in candidate order", () => {
    const words = ["sta", "brr", "kaa sss", "ok"].map((w) => candidate(w));
    const failures = validate(words, lang).map((f) => [f.candidate.word, f.message, f.check]);
    expect(failures).toEqual([
      ["brr", "no vowel", "vowel"],
      ["brr", "double letter", "double"],
      ["kaa sss", "double letter", "double"],
      ["kaa sss", "no vowel", "vowel"],
    ]);
  });

  it("runs each candidate's words with its part's flags", () => {
    const failures = validate([candidate("ha"), candidate("ha", "N"), candidate("ha", "V")], lang);
    expect(failures.map((f) => [f.candidate.key, f.check])).toEqual([
      ["ha undefined", "plain"],
      ["ha V", "plain"],
    ]);
  });
});
