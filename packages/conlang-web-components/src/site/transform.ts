import { ApiConfig, ApiData, ApiWord } from "../apiTypes";
import { DEFAULT_DOCS } from "../lang/docs";
import { DEFAULT_GENERATION, GenerationInstance } from "../lang/generation";
import { DEFAULT_PIPELINES, Flags, PipelineSet } from "../lang/pipeline";
import { sentenceConvert } from "../lang/word";
import { configOrEmpty, DEFAULT_KEY_VALUE } from "../providers/config";
import { entrySort, prefixSplit } from "../providers/dictionary";
import { uri } from "../util";
import { BaseEntry, DerivedFields, FullEntry, LangConfigData, LanguageConfigFunction, TranscribedWord } from "./types";

type ApiDictionary = Pick<ApiData, "words" | "meanings" | "sections">;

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

export function transformEntries<T extends object>(d: ApiDictionary, derive: (word: ApiWord) => T): (BaseEntry & T)[] {
  const mMeanings = d.meanings.map((meaning) => {
    const [prefix, eng] = prefixSplit(meaning.eng);
    const sections = meaning.sections.map((s) => d.sections.find((j) => j.hash === s)!);
    return { ...meaning, eng, prefix, sections };
  });
  const mWords = d.words
    .map((word) => {
      const sections = word.sections.map((s) => d.sections.find((j) => j.hash === s)!);
      const meanings = word.meanings.map((s) => mMeanings.find((j) => j.hash === s)!);
      return { ...word, ...derive(word), sections, meanings };
    })
    .sort(entrySort);
  return mWords.map((word, idx) => {
    const matching = mWords.filter((j) => j.sol === word.sol);
    const link = matching.length === 1 ? uri`/w/${word.sol}` : uri`/w/${word.sol}/${matching.indexOf(word) + 1}`;
    return { ...word, link, index: idx + 1 };
  });
}

export function createTransformDictionary(
  deriveFields: (word: ApiWord, lang: LangConfigData) => DerivedFields,
  transcriptionFlags: (word: TranscribedWord) => Flags,
): (lang: LangConfigData, d: ApiDictionary) => FullEntry[] {
  return (lang, d) =>
    transformEntries(d, (word) => {
      const flags = transcriptionFlags(word);
      const phonemic = lang.phonemic(word.sol, flags);
      const phonetic = lang.phonetic(word.sol, flags);
      return { ...deriveFields(word, lang), phonemic, phonetic };
    });
}
