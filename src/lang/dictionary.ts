import { ApiData, entrySort, uri } from "conlang-web-components";

import { FullEntry, Modern, SimpleEntry } from "providers/dictionary";
import { LangConfigData } from "providers/langConfig";

type ApiDictionary = Pick<ApiData, "words" | "meanings" | "sections">;

export function transformDictionary(lang: LangConfigData, d: ApiDictionary): FullEntry[] {
  const mMeanings = d.meanings.map((meaning) => {
    const sections = meaning.sections.map((s) => d.sections.find((j) => j.hash === s)!);
    return { ...meaning, sections };
  });
  const mWords = d.words
    .map((word) => {
      const mod = word.ex === "-" ? Modern.NO : word.ex !== undefined ? Modern.YES : Modern.UNKNOWN;
      const ipa = lang.ipa(word.sol);
      const phon = lang.syllable.ipa(word.sol);
      const sections = word.sections.map((s) => d.sections.find((j) => j.hash === s)!);
      const meanings = word.meanings.map((s) => mMeanings.find((j) => j.hash === s)!);
      return { ...word, mod, ipa, phon, sections, meanings };
    })
    .sort(entrySort);
  return mWords.map((word, idx) => {
    const matching = mWords.filter((j) => j.sol === word.sol);
    const link = matching.length === 1 ? uri`/w/${word.sol}` : uri`/w/${word.sol}/${matching.indexOf(word) + 1}`;
    return { ...word, link, index: idx + 1 };
  });
}

export function simpleTransformDictionary(d: ApiDictionary, linkPrefix: string = ""): SimpleEntry[] {
  const mMeanings = d.meanings.map((meaning) => {
    const sections = meaning.sections.map((s) => d.sections.find((j) => j.hash === s)!);
    return { ...meaning, sections };
  });
  const mWords = d.words
    .map((word) => {
      const sections = word.sections.map((s) => d.sections.find((j) => j.hash === s)!);
      const meanings = word.meanings.map((s) => mMeanings.find((j) => j.hash === s)!);
      return { ...word, sections, meanings };
    })
    .sort(entrySort);
  return mWords.map((word) => {
    const matching = mWords.filter((j) => j.sol === word.sol);
    const link =
      linkPrefix + (matching.length === 1 ? uri`/w/${word.sol}` : uri`/w/${word.sol}/${matching.indexOf(word) + 1}`);
    return { ...word, link };
  });
}
