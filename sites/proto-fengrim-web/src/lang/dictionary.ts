import { ApiWord, DerivedFields, LangConfigData } from "@rymiel/conlang-web-components";

import { Modern } from "./modern";

declare module "@rymiel/conlang-web-components" {
  interface LangEntryFields {
    mod: Modern;
  }
}

export function deriveFields(lang: LangConfigData, word: ApiWord): DerivedFields {
  const mod = word.ex === "-" ? Modern.NO : word.ex !== undefined ? Modern.YES : Modern.UNKNOWN;
  const phonetic = lang.phonetic(word.sol);
  const phonemic = lang.phonemic(word.sol);
  const disp = `*${word.sol}`;
  return { mod, phonetic, phonemic, disp };
}
