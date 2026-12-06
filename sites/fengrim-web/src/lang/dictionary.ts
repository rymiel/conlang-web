import { ApiWord, DerivedFields } from "@rymiel/conlang-web-components";

import { WordClass, wordClassOf } from "./wordClass";

declare module "@rymiel/conlang-web-components" {
  interface LangEntryFields {
    wordClass: WordClass | null;
  }
}

export function deriveFields(word: ApiWord): DerivedFields {
  return { wordClass: wordClassOf(word.part) };
}
