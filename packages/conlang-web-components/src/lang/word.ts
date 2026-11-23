const LETTER = /\p{L}/u;

export function hasLetter(word: string): boolean {
  return LETTER.test(word);
}

export function phraseWords(phrase: string): string[] {
  return phrase
    .split(/[_\s]+/)
    .map((word) => word.replace(/^-+|-+$/g, ""))
    .filter((word) => word !== "");
}

export function phraseConvert<T>(phrase: string, convertWord: (word: string) => T): T[] {
  return phraseWords(phrase).map(convertWord);
}

export function sentenceConvert(sentence: string, convertWord: (word: string) => string): string {
  return sentence
    .split(/[,.?!]+/g)
    .map((phrase) => phraseConvert(phrase, (word) => (hasLetter(word) ? convertWord(word) : word)).join(" "))
    .filter((phrase) => phrase !== "")
    .join(" | ");
}
