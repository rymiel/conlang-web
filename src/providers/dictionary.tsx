import { ApiMeaning, ApiSection, ApiWord } from "conlang-web-components";
import { createContext } from "react";

export enum Modern {
  NO,
  YES,
  UNKNOWN,
}

export interface FullEntry extends Omit<ApiWord, "meanings" | "sections"> {
  mod: Modern;
  /** Phonetic IPA transcription (narrow) [ ... ] */
  ipa: string;
  /** Phonemic IPA transcription (broad) / ... / */
  phon: string;
  link: string;
  index: number;

  meanings: FullMeaning[];
  sections: FullSection[];
}

export interface FullMeaning extends Omit<ApiMeaning, "sections"> {
  sections: FullSection[];
}

export interface FullSection extends ApiSection {}

export interface DictionaryData {
  entries: readonly FullEntry[] | null;
  refresh: () => Promise<void>;
}

export const Dictionary = createContext<DictionaryData>({
  entries: null,
  refresh: () => {
    throw new Error("No dictionary context provided");
  },
});

export interface SimpleEntry extends Omit<ApiWord, "meanings" | "sections"> {
  link: string;
  meanings: SimpleMeaning[];
  sections: SimpleSection[];
}

export interface SimpleMeaning extends Omit<ApiMeaning, "sections"> {
  sections: FullSection[];
}

export interface SimpleSection extends ApiSection {}
