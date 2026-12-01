// Solera Morph (style/soleraMorph.ttf) has a codepoint per letter, the stress
// mark and a break between the parts of a word, and picks each letter's form
// itself. Anything else is left out.
const SCRIPT: ReadonlyMap<string, string> = new Map([
  ["s", "\u{E000}"],
  ["m", "\u{E001}"],
  ["n", "\u{E002}"],
  ["ǹ", "\u{E003}"],
  ["r", "\u{E004}"],
  ["l", "\u{E005}"],
  ["t", "\u{E006}"],
  ["d", "\u{E007}"],
  ["k", "\u{E008}"],
  ["g", "\u{E009}"],
  ["f", "\u{E00A}"],
  ["p", "\u{E00B}"],
  ["j", "\u{E00C}"],
  ["x", "\u{E00D}"],
  ["a", "\u{E010}"],
  ["e", "\u{E011}"],
  ["i", "\u{E012}"],
  ["o", "\u{E013}"],
  ["à", "\u{E014}"],
  ["u", "\u{E015}"],
  ["y", "\u{E016}"],
  ["á", "\u{E014}\u{E020}"],
  ["é", "\u{E011}\u{E020}"],
  ["í", "\u{E012}\u{E020}"],
  ["ó", "\u{E013}\u{E020}"],
  ["ú", "\u{E015}\u{E020}"],
  ["ý", "\u{E016}\u{E020}"],
  ["'", "\u{E020}"],
  ["-", "\u{E021}"],
]);

const LETTER = /[\u{E000}-\u{E016}]/u;

const LTR = "\u202D";
const RTL = "\u202E";
const POP = "\u202C";

function scriptWord(word: string): string {
  return [...word.toLowerCase()].map((c) => SCRIPT.get(c) ?? "").join("");
}

// The font's rules read each word left to right on screen. So each word is reversed and
// forced left-to-right, inside a right-to-left override that orders the words.
export function scriptMultiUnicode(sentence: string): string {
  const words = sentence
    .split(/\s+/)
    .map(scriptWord)
    .filter((word) => LETTER.test(word));
  if (words.length === 0) {
    return "";
  }

  return RTL + words.map((word) => LTR + [...word].reverse().join("") + POP).join(" ") + POP;
}
