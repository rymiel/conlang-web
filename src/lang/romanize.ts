import { gsub } from "conlang-web-components";

export function romanize(word: string): string {
  if (word.startsWith("[")) word = word.slice(1);
  if (word.endsWith("]")) word = word.slice(0, -1);
  word = word.trim();

  word = gsub(word, [
    ["cʰ", "τj"],
    ["c", "dj"],
    ["tsʰ", "c"],
    ["pʰ", "π"],
    ["tʰ", "τ"],
    ["kʰ", "κ"],
    ["sʰ", "x"],
    ["ts", "z"],
    ["p", "b"],
    ["t", "d"],
    ["k", "g"],
    ["π", "p"],
    ["τ", "t"],
    ["κ", "k"],
    ["ɲ", "nj"],
    ["ç", "sj"],
    [/b(\.|$)/g, "p"],
    [/d(\.|$)/g, "t"],
    [/g(\.|$)/g, "k"],
    ["ɛ", "ee"],
    ["ɔ", "oo"],
    [/([eo])\1([LMHRF])/g, "$1$2$1"],
    ["L", "\u030C"],
    ["H", "\u0304"],
    ["R", "\u0301"],
    ["F", "\u0300"],
    ["M", ""],
    [".", ""],
  ]);
  word = word.normalize("NFC");
  return word;
}
