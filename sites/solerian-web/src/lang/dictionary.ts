import { ApiWord, DerivedFields } from "@rymiel/conlang-web-components";

import { Irregular } from "lang/inflection";
import { AnyPattern, determinePattern, Paradigm, paradigmOf } from "lang/paradigm";
import { scriptMultiUnicode } from "lang/script";

declare module "@rymiel/conlang-web-components" {
  interface LangWordFields {
    irregular?: Irregular;
  }

  interface LangEntryFields {
    paradigm: Paradigm | null;
    class: AnyPattern | null;
    script: string;
  }
}

export function deriveFields(word: ApiWord): DerivedFields {
  const paradigm = paradigmOf(word.part);
  let cls: AnyPattern | null = null;
  if (paradigm !== null) {
    cls = word.irregular !== undefined ? "X" : (determinePattern(word.lemma, paradigm) ?? "?");
  }
  const script = scriptMultiUnicode(word.lemma);
  const disp = word.lemma;
  return { paradigm, class: cls, script, disp };
}
