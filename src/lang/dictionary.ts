import { ApiWord, createTransformDictionary, DerivedFields, LangConfigData } from "conlang-web-components";

import { Modern } from "./modern";

declare module "conlang-web-components" {
  interface LangEntryFields {
    mod: Modern;
    phon: string;
  }
}

function deriveFields(lang: LangConfigData, word: ApiWord): DerivedFields {
  const mod = word.ex === "-" ? Modern.NO : word.ex !== undefined ? Modern.YES : Modern.UNKNOWN;
  const ipa = lang.ipa(word.sol);
  const phon = lang.syllable.ipa(word.sol);
  const disp = `*${word.sol}`;
  return { mod, ipa, phon, disp };
}

export const transformDictionary = createTransformDictionary(deriveFields);
