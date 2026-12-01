import { ApiWord, DerivedFields } from "@rymiel/conlang-web-components";

import { Irregular } from "lang/inflection";
import { AnyPattern, determinePattern, Paradigm, paradigmOf } from "lang/paradigm";

declare module "@rymiel/conlang-web-components" {
  interface LangWordFields {
    irregular?: Irregular;
  }

  interface LangEntryFields {
    paradigm: Paradigm | null;
    class: AnyPattern | null;
  }
}

export function deriveFields(word: ApiWord): DerivedFields {
  const paradigm = paradigmOf(word.part);
  let cls: AnyPattern | null = null;
  if (paradigm !== null) {
    cls = word.irregular !== undefined ? "X" : (determinePattern(word.lemma, paradigm) ?? "?");
  }
  return { paradigm, class: cls };
}
