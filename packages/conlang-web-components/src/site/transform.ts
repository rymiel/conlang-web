import { AnyApiWord, ApiConfig, ApiData, ApiSection, ApiWord } from "../apiTypes";
import { configOrEmpty, DEFAULT_KEY_VALUE } from "../config";
import { entrySort } from "../dictionary";
import { DEFAULT_DOCS } from "../lang/docs";
import { DEFAULT_GENERATION, GenerationInstance } from "../lang/generation";
import { DEFAULT_PIPELINES, Flags, PipelineSet, WordTransform } from "../lang/pipeline";
import { sentenceConvert } from "../lang/word";
import { uri } from "../util";
import { displayLemma, LanguageInfo } from "./languages";
import { BasicWord, DerivedFields, LangConfigData, Meaning, Site } from "./types";

/** The pipelines cwc runs by name, in every site. */
export const KNOWN_PIPELINES = ["phonemic", "phonetic"] as const;

type ApiDictionary<W extends AnyApiWord> = Pick<ApiData<W>, "words" | "meanings" | "sections">;

/** An entry before the language's derived fields. */
type BaseEntry<W extends AnyApiWord> = Omit<W, "meanings" | "sections"> & {
  link: string;
  index: number;
  stored: W;
  meanings: Meaning[];
  sections: ApiSection[];
};

export function createTransformConfig(
  entryPoints: readonly string[],
  script?: (sentence: string) => string,
): (config: ApiConfig) => LangConfigData {
  return (config) => {
    const generation = new GenerationInstance(configOrEmpty(config.generation, DEFAULT_GENERATION));
    const abbreviations = configOrEmpty(config.abbr, DEFAULT_KEY_VALUE);
    const parts = configOrEmpty(config.parts, DEFAULT_KEY_VALUE);
    const docs = configOrEmpty(config.docs, DEFAULT_DOCS).content;
    const pipelines = new PipelineSet(configOrEmpty(config.pipelines, DEFAULT_PIPELINES));
    const transforms = new Map(entryPoints.map((name) => [name, pipelines.transform(name)]));
    const transform = (name: string): WordTransform => {
      const run = transforms.get(name);
      if (run === undefined) throw new Error(`"${name}" isn't one of the site's entry points.`);
      return run;
    };
    const phonemicWord = transform("phonemic");
    const phoneticWord = transform("phonetic");
    const phonemic = (sentence: string, flags: Flags = {}) => sentenceConvert(sentence, (w) => phonemicWord(w, flags));
    const phonetic = (sentence: string, flags: Flags = {}) => sentenceConvert(sentence, (w) => phoneticWord(w, flags));

    return { generation, abbreviations, parts, docs, pipelines, phonemic, phonetic, script, transform, config };
  };
}

export function transformEntries<W extends AnyApiWord, T extends object>(
  d: ApiDictionary<W>,
  derive: (word: W) => T,
): (BaseEntry<W> & T)[] {
  const sections = new Map(d.sections.map((s) => [s.hash, s]));
  const meanings = new Map(
    d.meanings.map((m) => [m.hash, { ...m, sections: m.sections.map((s) => sections.get(s)!) }]),
  );
  const words = d.words
    .map((word) => ({
      ...word,
      ...derive(word),
      stored: word,
      sections: word.sections.map((s) => sections.get(s)!),
      meanings: word.meanings.map((m) => meanings.get(m)!),
    }))
    .sort(entrySort);
  const homonyms = new Map<string, number>();
  for (const word of words) homonyms.set(word.lemma, (homonyms.get(word.lemma) ?? 0) + 1);
  const numbered = new Map<string, number>();
  return words.map((word, idx) => {
    const n = (numbered.get(word.lemma) ?? 0) + 1;
    numbered.set(word.lemma, n);
    const link = homonyms.get(word.lemma) === 1 ? uri`/w/${word.lemma}` : uri`/w/${word.lemma}/${n}`;
    return { ...word, link, index: idx + 1 };
  });
}

export function createDeriveEntry(
  deriveFields: (word: ApiWord) => DerivedFields,
  transcriptionFlags: (word: BasicWord) => Flags,
  language: LanguageInfo,
): Site["deriveEntry"] {
  return (lang, word) => {
    const flags = transcriptionFlags(word);
    const phonemic = lang.phonemic(word.lemma, flags);
    const phonetic = lang.phonetic(word.lemma, flags);
    const { disp = word.lemma, ...derived } = deriveFields(word);
    const script = lang.script?.(word.lemma);
    return {
      ...derived,
      disp: displayLemma(language, disp),
      phonemic,
      phonetic,
      ...(script !== undefined && { script }),
    };
  };
}
