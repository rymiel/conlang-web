import { PipelinesConfig } from "../../src/lang/pipeline";

export const WORKED_EXAMPLES: PipelinesConfig = {
  groups: { full: "àeiouy" },
  tables: {
    vowel: {
      columns: ["plain", "stressed", "marked"],
      rows: [
        ["à", "á", "à'"],
        ["e", "é", "e'"],
        ["i", "í", "i'"],
        ["o", "ó", "o'"],
        ["u", "ú", "u'"],
        ["y", "ý", "y'"],
      ],
    },
    voicing: {
      columns: ["voiced", "voiceless"],
      rows: [
        ["dz", "ts"],
        ["b", "p"],
        ["d", "t"],
        ["g", "k"],
        ["v", "f"],
        ["z", "s"],
        ["ɣ", "x"],
      ],
    },
    spelling: {
      columns: ["ipa", "roman"],
      rows: [
        ["cʰ", "tj"],
        ["c", "dj"],
        ["tsʰ", "c"],
        ["pʰ", "p"],
        ["tʰ", "t"],
        ["kʰ", "k"],
        ["sʰ", "x"],
        ["ts", "z"],
        ["p", "b"],
        ["t", "d"],
        ["k", "g"],
        ["ɲ", "nj"],
        ["ç", "sj"],
        ["ɛ", "ee"],
        ["ɔ", "oo"],
      ],
    },
    devoice: {
      columns: ["lenis", "fortis"],
      rows: [
        ["b", "p"],
        ["d", "t"],
        ["g", "k"],
      ],
    },
    tone: {
      columns: ["letter", "mark"],
      rows: [
        ["L", "\\u030C"],
        ["H", ""],
        ["R", "\\u0301"],
        ["F", "\\u0300"],
      ],
    },
  },
  pipelines: {
    normalize: "{vowel.stressed} -> {vowel.marked}\n@call normalize_marked\n{vowel.marked} -> {vowel.stressed}",
    normalize_marked: [
      "@first",
      "@unless [{full}]",
      "a -> à",
      "",
      "@if '",
      "@if ^[^{full}]*[{full}][^{full}]*$",
      "' -> ∅",
      "",
      "@first",
      "@unless '",
      "@if [{full}].*[{full}]",
      "∅ -> ' / [{full}] _",
    ].join("\n"),
    devoicing: "{voicing.voiced} -> {voicing.voiceless}",
    romanize: [
      "{spelling.ipa} -> {spelling.roman}",
      "{devoice.lenis} -> {devoice.fortis} / _ (?:\\.|$)",
      "([eo])\\1([LMHRF]) -> $1$2$1",
      "{tone.letter} -> {tone.mark}",
      "\\. -> ∅",
      "@unicode NFC",
    ].join("\n"),
  },
  enabled: [],
};
