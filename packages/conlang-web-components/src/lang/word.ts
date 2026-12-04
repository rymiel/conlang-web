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

/** The words of each phrase of a sentence. A phrase with no words is left out. */
export function sentencePhrases(sentence: string): string[][] {
  return sentence
    .split(/[,.?!]+/g)
    .map(phraseWords)
    .filter((words) => words.length > 0);
}

export function sentenceConvert(sentence: string, convertWord: (word: string) => string): string {
  return sentencePhrases(sentence)
    .map((words) => words.map((word) => (hasLetter(word) ? convertWord(word) : word)).join(" "))
    .join(" | ");
}
