import { AnyApiWord, ApiConfig, ApiData, ApiSection, ApiWord } from "../apiTypes";
import { configOrEmpty, DEFAULT_KEY_VALUE, KeyValue, partName } from "../config";
import { entrySort } from "../dictionary";
import { DEFAULT_DOCS } from "../lang/docs";
import { DEFAULT_GENERATION, GenerationInstance } from "../lang/generation";
import { DEFAULT_PIPELINES } from "../lang/pipeline/config";
import { Flags } from "../lang/pipeline/run";
import { PipelineSet, WordTransform } from "../lang/pipeline/set";
import { sentenceConvert } from "../lang/word";
import { uri } from "../util";
import { loadCoordinates } from "./coordinates";
import { DEFAULT_STATS } from "./frequency";
import { labelClass, loadLabels } from "./labels";
import { BasicWord, DerivedFields, LangConfigData, Meaning, Site } from "./types";

/** The pipelines cwc runs by name, in every site. `generate` turns the generator's output into a lemma. */
export const KNOWN_PIPELINES = ["phonemic", "phonetic", "generate"] as const;

/** No-op pipelines for when there are load errors. */
const NO_PIPELINES = new PipelineSet(DEFAULT_PIPELINES);

function loadPipelines(config: unknown): PipelineSet {
  const pipelines = new PipelineSet(configOrEmpty(config, DEFAULT_PIPELINES));
  if (pipelines.errors.length === 0) return pipelines;
  console.warn("The pipelines have errors, so none of them run.", pipelines.errors);
  return NO_PIPELINES;
}

type ApiDictionary<W extends AnyApiWord> = Pick<ApiData<W>, "words" | "meanings" | "sections">;

/** An entry before the language's derived fields. */
type BaseEntry<W extends AnyApiWord> = Omit<W, "meanings" | "sections"> & {
  link: string;
  anchor: string;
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
    const labels = loadLabels(config.labels);
    const coordinates = loadCoordinates(config.coordinates);
    const docs = configOrEmpty(config.docs, DEFAULT_DOCS).content;
    const stats = configOrEmpty(config.stats, DEFAULT_STATS);
    const pipelines = loadPipelines(config.pipelines);
    const transforms = new Map(entryPoints.map((name) => [name, pipelines.transform(name)]));
    const transform = (name: string): WordTransform => {
      const run = transforms.get(name);
      if (run === undefined) throw new Error(`"${name}" isn't one of the site's entry points.`);
      return run;
    };
    const sentence =
      (word: WordTransform) =>
      (text: string, flags: Flags = {}) =>
        sentenceConvert(text, (w) => word(w, flags));
    const phonemic = sentence(transform("phonemic"));
    const phonetic = pipelines.has("phonetic") ? sentence(transform("phonetic")) : undefined;

    return {
      generation,
      abbreviations,
      parts,
      labels,
      coordinates,
      docs,
      stats,
      pipelines,
      phonemic,
      ...(phonetic && { phonetic }),
      script,
      transform,
      config,
    };
  };
}

/**
 * The ids of the part headings on each lemma's word page, in page order: the part name, with `_2`, `_3` and so on
 * after the lemma's first entry of that part, as Wiktionary does.
 */
export function partAnchors(words: readonly BasicWord[], parts: KeyValue): string[] {
  const seen = new Map<string, number>();
  return words.map((word) => {
    const name = partName(parts, word.part).replaceAll(" ", "_");
    const key = `${word.lemma}\0${name}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return n === 1 ? name : `${name}_${n}`;
  });
}

type HeaderFields = { script?: string; phonemic: string; phonetic?: string };

/**
 * Whether a lemma's entries can share one word page header.
 */
export function sharesHeader(entries: readonly HeaderFields[]): boolean {
  const [first, ...rest] = entries;
  return rest.every(
    (e) => e.script === first?.script && e.phonemic === first?.phonemic && e.phonetic === first?.phonetic,
  );
}

export function transformEntries<W extends AnyApiWord, T extends object>(
  d: ApiDictionary<W>,
  parts: KeyValue,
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
    .sort(entrySort(parts));
  const homonyms = new Map<string, number>();
  for (const word of words) homonyms.set(word.lemma, (homonyms.get(word.lemma) ?? 0) + 1);
  const anchors = partAnchors(words, parts);
  return words.map((word, idx) => {
    const anchor = anchors[idx]!;
    const link = homonyms.get(word.lemma) === 1 ? uri`/w/${word.lemma}` : uri`/w/${word.lemma}#${anchor}`;
    return { ...word, link, anchor, index: idx + 1 };
  });
}

export function createDeriveEntry(deriveFields: (word: ApiWord) => DerivedFields): Site["deriveEntry"] {
  return (lang, word) => {
    const flags = lang.pipelines.partFlags(word.part);
    const phonemic = lang.phonemic(word.lemma, flags);
    const phonetic = lang.phonetic?.(word.lemma, flags);
    const script = lang.script?.(word.lemma);
    const fields = deriveFields(word);
    const cls = fields.class === undefined ? labelClass(lang.labels, word) : undefined;
    return {
      ...fields,
      // A site that narrows `class` derives its own, which this never replaces.
      ...(cls !== undefined && ({ class: cls } as Pick<DerivedFields, "class">)),
      phonemic,
      ...(phonetic !== undefined && { phonetic }),
      ...(script !== undefined && { script }),
    };
  };
}
