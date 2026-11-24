import { ApiWord, DerivedFields } from "@rymiel/conlang-web-components";

import { WordClass, wordClassOf } from "./wordClass";

declare module "@rymiel/conlang-web-components" {
  interface LangEntryFields {
    wordClass: WordClass | null;
  }
}

function displayWord({ part, lemma }: { part: string; lemma: string }): string {
  if (part === "root") {
    return `√${lemma}`;
  } else {
    return lemma;
  }
}

export function deriveFields(word: ApiWord): DerivedFields {
  const wordClass = wordClassOf(word.part);
  const disp = displayWord(word);
  return { wordClass, disp };
}
