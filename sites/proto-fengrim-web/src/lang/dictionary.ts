import { ApiWord, DerivedFields, LangConfigData } from "@rymiel/conlang-web-components";

import { Modern } from "./modern";

declare module "@rymiel/conlang-web-components" {
  interface LangEntryFields {
    mod: Modern;
    phon: string;
  }
}

export function deriveFields(lang: LangConfigData, word: ApiWord): DerivedFields {
  const mod = word.ex === "-" ? Modern.NO : word.ex !== undefined ? Modern.YES : Modern.UNKNOWN;
  const ipa = lang.ipa(word.sol);
  const phon = lang.syllable.ipa(word.sol);
  const disp = `*${word.sol}`;
  return { mod, ipa, phon, disp };
}
