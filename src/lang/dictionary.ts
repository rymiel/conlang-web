import { ApiData, ApiWord, entrySort, prefixSplit, uri } from "conlang-web-components";

import { FullEntry, OptionalEntryFields } from "providers/dictionary";
import { LangConfigData } from "providers/langConfig";

import { Modern } from "./modern";

type ApiDictionary = Pick<ApiData, "words" | "meanings" | "sections">;

export interface LangEntryFields extends OptionalEntryFields {
  mod: Modern;
  phon: string;
}

function deriveFields(lang: LangConfigData, word: ApiWord) {
  const mod = word.ex === "-" ? Modern.NO : word.ex !== undefined ? Modern.YES : Modern.UNKNOWN;
  const ipa = lang.ipa(word.sol);
  const phon = lang.syllable.ipa(word.sol);
  const disp = `*${word.sol}`;
  return { mod, ipa, phon, disp };
}

export function transformDictionary(lang: LangConfigData, d: ApiDictionary): FullEntry[] {
  const mMeanings = d.meanings.map((meaning) => {
    const [prefix, eng] = prefixSplit(meaning.eng);
    const sections = meaning.sections.map((s) => d.sections.find((j) => j.hash === s)!);
    return { ...meaning, eng, prefix, sections };
  });
  const mWords = d.words
    .map((word) => {
      const sections = word.sections.map((s) => d.sections.find((j) => j.hash === s)!);
      const meanings = word.meanings.map((s) => mMeanings.find((j) => j.hash === s)!);
      return { ...word, ...deriveFields(lang, word), sections, meanings };
    })
    .sort(entrySort);
  return mWords.map((word, idx) => {
    const matching = mWords.filter((j) => j.sol === word.sol);
    const link = matching.length === 1 ? uri`/w/${word.sol}` : uri`/w/${word.sol}/${matching.indexOf(word) + 1}`;
    return { ...word, link, index: idx + 1 };
  });
}
