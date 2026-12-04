import { describe, expect, it } from "vitest";

import { createTransformConfig, KNOWN_PIPELINES } from "../src/site/transform";
import { ValidationCandidate, ValidationFailure } from "../src/site/types";
import { validate } from "../src/site/validation";

const lang = createTransformConfig(KNOWN_PIPELINES)({
  pipelines: {
    groups: {},
    pipelines: {},
    checks: {
      vowel: { require: ".*[aeiou].*", message: "no vowel" },
      double: { forbid: "(.)\\1", message: "double letter" },
    },
  },
});

const candidate = (word: string): ValidationCandidate => ({ key: word, label: `"${word}"`, word });
const words = ["sta", "brr", "kaa sss", "ok"].map(candidate);
const noA = (candidates: readonly ValidationCandidate[]): ValidationFailure[] =>
  candidates.filter((c) => !c.word.includes("a")).map((c) => [c, "no a"]);

describe("validate", () => {
  it("checks each word, and lists a candidate's failures together, the site's own first", () => {
    const failures = validate(words, lang, noA).map((f) => [f.candidate.word, f.message, f.check]);
    expect(failures).toEqual([
      ["brr", "no a", null],
      ["brr", "no vowel", "vowel"],
      ["brr", "double letter", "double"],
      ["kaa sss", "double letter", "double"],
      ["kaa sss", "no vowel", "vowel"],
      ["ok", "no a", null],
    ]);
  });
});
