const LETTER = /\p{L}/u;

// The punctuation of example sentences, as regex character class contents. Every tokenizer of a source line drops it.
// Besides it, a source line marks a highlighted word with `*`, a clitic with `=`, a morpheme with `-`, the words of one
// token with `_` and an infix with `<>`, and writes a null morpheme or dropped word as `NULL_SIGN`.
export const OPENING_PUNCTUATION = String.raw`“(\[`;
const CLOSING_PUNCTUATION = String.raw`”)\]`;
/** The punctuation that ends a phrase, which the transcriptions show as a prosodic break. */
const PHRASE_BREAKS = String.raw`,.?!:;`;
export const PUNCTUATION = OPENING_PUNCTUATION + CLOSING_PUNCTUATION + PHRASE_BREAKS;
export const NULL_SIGN = "∅";

const ANY_PUNCTUATION = new RegExp(`[${PUNCTUATION}]`, "g");
const PHRASE_BREAK = new RegExp(`[${PHRASE_BREAKS}]+`);

/** The words of a lemma, as written. */
export function lemmaWords(lemma: string): string[] {
  return lemma.split(" ");
}

export function isMultiWord(lemma: string): boolean {
  return lemmaWords(lemma).length > 1;
}

export function hasLetter(word: string): boolean {
  return LETTER.test(word);
}

export function phraseWords(phrase: string): string[] {
  return phrase
    .replace(ANY_PUNCTUATION, "")
    .split(/[_\s]+/)
    .map((word) => word.replace(/^-+|-+$/g, ""))
    .filter((word) => word !== "");
}

export function phraseConvert<T>(phrase: string, convertWord: (word: string) => T): T[] {
  return phraseWords(phrase).map(convertWord);
}

/** The words of each phrase of a sentence. A phrase with no words is left out. */
export function sentencePhrases(sentence: string): string[][] {
  return sentence
    .split(PHRASE_BREAK)
    .map(phraseWords)
    .filter((words) => words.length > 0);
}

export function sentenceConvert(sentence: string, convertWord: (word: string) => string): string {
  return sentencePhrases(sentence)
    .map((words) => words.map((word) => (hasLetter(word) ? convertWord(word) : word)).join(" "))
    .join(" | ");
}
