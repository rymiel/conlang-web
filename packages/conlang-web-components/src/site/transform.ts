import { AnyApiWord, ApiConfig, ApiData, ApiSection, ApiWord } from "../apiTypes";
import { configOrEmpty, DEFAULT_KEY_VALUE } from "../config";
import { entrySort } from "../dictionary";
import { DEFAULT_DOCS } from "../lang/docs";
import { DEFAULT_GENERATION, GenerationInstance } from "../lang/generation";
import { DEFAULT_PIPELINES, Flags, PipelineSet } from "../lang/pipeline";
import { sentenceConvert } from "../lang/word";
import { uri } from "../util";
import { displayLemma, LanguageInfo } from "./languages";
import { BasicWord, DerivedFields, FullMeaning, LangConfigData, LanguageConfigFunction, Site } from "./types";

/** The pipelines cwc runs by name, in every site. */
export const KNOWN_PIPELINES = ["phonemic", "phonetic"] as const;

type ApiDictionary<W extends AnyApiWord> = Pick<ApiData<W>, "words" | "meanings" | "sections">;

/** An entry before the language's derived fields. */
type BaseEntry<W extends AnyApiWord> = Omit<W, "meanings" | "sections"> & {
  link: string;
  index: number;
  stored: W;
  meanings: FullMeaning[];
  sections: ApiSection[];
};

export function createTransformConfig(languageConfig: LanguageConfigFunction): (config: ApiConfig) => LangConfigData {
  return (config) => {
    const generation = new GenerationInstance(configOrEmpty(config.generation, DEFAULT_GENERATION));
    const abbreviations = configOrEmpty(config.abbr, DEFAULT_KEY_VALUE);
    const parts = configOrEmpty(config.parts, DEFAULT_KEY_VALUE);
    const docs = configOrEmpty(config.docs, DEFAULT_DOCS).content;
    const pipelines = new PipelineSet(configOrEmpty(config.pipelines, DEFAULT_PIPELINES));
    const lang = languageConfig(config, pipelines);
    const phonemicWord = pipelines.transform("phonemic");
    const phoneticWord = pipelines.transform("phonetic");
    const phonemic = (sentence: string, flags: Flags = {}) => sentenceConvert(sentence, (w) => phonemicWord(w, flags));
    const phonetic = (sentence: string, flags: Flags = {}) => sentenceConvert(sentence, (w) => phoneticWord(w, flags));

    return { ...lang, generation, abbreviations, parts, docs, pipelines, phonemic, phonetic, config };
  };
}

export function transformEntries<W extends AnyApiWord, T extends object>(
  d: ApiDictionary<W>,
  derive: (word: W) => T,
): (BaseEntry<W> & T)[] {
  const mMeanings = d.meanings.map((meaning) => {
    const sections = meaning.sections.map((s) => d.sections.find((j) => j.hash === s)!);
    return { ...meaning, sections };
  });
  const mWords = d.words
    .map((word) => {
      const sections = word.sections.map((s) => d.sections.find((j) => j.hash === s)!);
      const meanings = word.meanings.map((s) => mMeanings.find((j) => j.hash === s)!);
      return { ...word, ...derive(word), stored: word, sections, meanings };
    })
    .sort(entrySort);
  return mWords.map((word, idx) => {
    const matching = mWords.filter((j) => j.lemma === word.lemma);
    const link = matching.length === 1 ? uri`/w/${word.lemma}` : uri`/w/${word.lemma}/${matching.indexOf(word) + 1}`;
    return { ...word, link, index: idx + 1 };
  });
}

export function createDeriveEntry(
  deriveFields: (word: ApiWord, lang: LangConfigData) => DerivedFields,
  transcriptionFlags: (word: BasicWord) => Flags,
  language: LanguageInfo,
): Site["deriveEntry"] {
  return (lang, word) => {
    const flags = transcriptionFlags(word);
    const phonemic = lang.phonemic(word.lemma, flags);
    const phonetic = lang.phonetic(word.lemma, flags);
    const { disp = word.lemma, ...derived } = deriveFields(word, lang);
    return { ...derived, disp: displayLemma(language, disp), phonemic, phonetic };
  };
}
