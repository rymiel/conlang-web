import { ApiData, ApiMeaning, ApiSection, ApiWord, entrySort, uri } from "conlang-web-components";

import { FullSection } from "providers/dictionary";

export const MODERN = "https://fengrim.rymiel.space";
export const MODERN_API = "https://solerian-api.rymiel.space/api/v2/elf/data";

export enum Modern {
  NO,
  YES,
  UNKNOWN,
}

export interface SimpleEntry extends Omit<ApiWord, "meanings" | "sections"> {
  link: string;
  meanings: SimpleMeaning[];
  sections: SimpleSection[];
}

export interface SimpleMeaning extends Omit<ApiMeaning, "sections"> {
  sections: FullSection[];
}

export interface SimpleSection extends ApiSection {}

type ApiDictionary = Pick<ApiData, "words" | "meanings" | "sections">;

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
