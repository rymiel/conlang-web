import { ApiConfig, ApiData, ApiWord } from "../apiTypes";
import { DEFAULT_DOCS } from "../lang/docs";
import { DEFAULT_GENERATION, GenerationInstance } from "../lang/generation";
import { DEFAULT_PIPELINES, PipelineSet } from "../lang/pipeline";
import { Flags } from "../lang/soundChange";
import { sentenceConvert } from "../lang/word";
import { configOrEmpty, DEFAULT_KEY_VALUE } from "../providers/config";
import { entrySort, prefixSplit } from "../providers/dictionary";
import { uri } from "../util";
import { BaseEntry, DerivedFields, FullEntry, LangConfigData, LanguageConfig } from "./types";

type ApiDictionary = Pick<ApiData, "words" | "meanings" | "sections">;

export function createTransformConfig(
  languageConfig: (config: ApiConfig, pipelines: PipelineSet) => LanguageConfig,
): (config: ApiConfig) => LangConfigData {
  return (config) => {
    const generation = new GenerationInstance(configOrEmpty(config.generation, DEFAULT_GENERATION));
    const abbreviations = configOrEmpty(config.abbr, DEFAULT_KEY_VALUE);
    const parts = configOrEmpty(config.parts, DEFAULT_KEY_VALUE);
    const docs = configOrEmpty(config.docs, DEFAULT_DOCS).content;
    const pipelines = new PipelineSet(configOrEmpty(config.pipelines, DEFAULT_PIPELINES));
    const lang = languageConfig(config, pipelines);
    const { initialize, finalize } = lang.soundChangeHooks;
    const phonemic = pipelines.withFallback("phonemic", (word, flags = {}) => finalize(initialize(word, flags), flags));
    const phonetic = pipelines.withFallback("phonetic", (word, flags) => lang.soundChange.soundChangeWord(word, flags));
    const phon = (sentence: string, flags: Flags = {}) => `/${sentenceConvert(sentence, (w) => phonemic(w, flags))}/`;
    const ipa = (sentence: string, flags: Flags = {}) => `[${sentenceConvert(sentence, (w) => phonetic(w, flags))}]`;

    return { ...lang, generation, abbreviations, parts, docs, pipelines, phonemic, phonetic, phon, ipa, config };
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
  deriveFields: (lang: LangConfigData, word: ApiWord) => DerivedFields,
): (lang: LangConfigData, d: ApiDictionary) => FullEntry[] {
  return (lang, d) => transformEntries(d, (word) => deriveFields(lang, word));
}
