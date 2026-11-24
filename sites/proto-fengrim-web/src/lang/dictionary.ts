import { ApiWord, DerivedFields } from "@rymiel/conlang-web-components";

import { Modern } from "./modern";

declare module "@rymiel/conlang-web-components" {
  interface LangWordFields {
    modern?: string | null;
  }

  interface LangEntryFields {
    mod: Modern;
  }
}

export function deriveFields(word: ApiWord): DerivedFields {
  const mod = word.modern === null ? Modern.NO : word.modern !== undefined ? Modern.YES : Modern.UNKNOWN;
  const disp = `*${word.lemma}`;
  return { mod, disp };
}
