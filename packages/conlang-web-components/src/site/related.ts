import { use } from "react";

import { createApiClient } from "../api";
import { AnyApiWord, ApiData, clientFields } from "../apiTypes";
import { useData } from "./context";
import { conversionIndex, type Conversions } from "./conversions";
import { Descent, displayLemma, LanguageId, LanguageInfo, LANGUAGES } from "./languages";
import { descentLink } from "./lineage";
import { languageKeywords, languageSearch, type SearchResult } from "./search";
import { showError } from "./toast";
import { createTransformConfig, KNOWN_PIPELINES, transformEntries } from "./transform";
import { AnyEntry, LangConfigData } from "./types";

export type RelatedConfig = Pick<LangConfigData, "config" | "parts" | "docs" | "pipelines" | "phonemic" | "phonetic">;

export interface RelatedLanguage {
  readonly id: LanguageId;
  readonly language: LanguageInfo;
  readonly entries: readonly AnyEntry[];
  readonly config: RelatedConfig;
  readonly etag: string | undefined;
  readonly conversions: Conversions<AnyEntry>;
  readonly search: (query: string) => SearchResult<AnyEntry>;
}

const transformConfig = createTransformConfig(KNOWN_PIPELINES);

function fetchData(id: LanguageId): Promise<ApiData<AnyApiWord>> {
  return createApiClient(LANGUAGES[id].api).lang<ApiData<AnyApiWord>>("/data");
}

function transformRelated(id: LanguageId, data: ApiData<AnyApiWord>): RelatedLanguage {
  const language = LANGUAGES[id];
  const config = transformConfig(data.config ?? {});
  const entries = transformEntries(data, config.parts, (word) => {
    const flags = config.pipelines.partFlags(word.part);
    const phonetic = config.phonetic?.(word.lemma, flags);
    return {
      phonemic: config.phonemic(word.lemma, flags),
      ...(phonetic !== undefined && { phonetic }),
    };
  }).map((entry) => ({ ...entry, link: language.url + entry.link }));
  const search = languageSearch(entries, languageKeywords(entries, config.parts), config.pipelines);
  return { id, language, entries, config, etag: data.etag, conversions: conversionIndex(entries), search };
}

async function settle(id: LanguageId, data: Promise<ApiData<AnyApiWord>>): Promise<RelatedLanguage | null> {
  try {
    return transformRelated(id, await data);
  } catch (error) {
    showError(error);
    return null;
  }
}

const cache = new Map<LanguageId, Promise<RelatedLanguage | null>>();
const listeners = new Set<() => void>();

function changed() {
  for (const listener of listeners) listener();
}

export function onRelatedChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function loadRelated(id: LanguageId): Promise<RelatedLanguage | null> {
  let promise = cache.get(id);
  if (promise === undefined) {
    promise = settle(id, fetchData(id));
    cache.set(id, promise);
  }
  return promise;
}

/**
 * Another language's data, or `null` if it failed to load: a neighbour's (`DESCENT`) at once, since it loads with
 * this site's data, and any other's once loaded, suspending until then.
 */
export function useRelated(id: LanguageId): RelatedLanguage | null {
  const { related } = useData();
  return related.has(id) ? related.get(id)! : use(loadRelated(id));
}

export async function checkRelated(): Promise<void> {
  const stale = await Promise.all(
    [...cache].map(async ([id, promise]) => {
      const shown = await promise;
      if (shown === null) return false;
      const data = await fetchData(id);
      if (data.etag === shown.etag) return false;
      cache.set(id, settle(id, Promise.resolve(data)));
      return true;
    }),
  );
  if (stale.includes(true)) changed();
}

export async function linkAncestor(descent: Descent, ancestor: string, descendant: string): Promise<void> {
  const language = LANGUAGES[descent.ancestor];
  const api = createApiClient(language.api);
  const data = await api.lang<ApiData<AnyApiWord>>("/data");
  const word = data.words.find((w) => w.hash === ancestor);
  if (word === undefined) {
    throw new Error(`Couldn't link the new word: ${language.name} has no word ${ancestor}`);
  }
  if (descentLink(word, descent.descendant) !== undefined) {
    throw new Error(
      `Couldn't link the new word: ${language.name} ${displayLemma(language, word.lemma)} is already linked`,
    );
  }
  const descendants = { ...word.descendants, [descent.descendant]: { word: descendant } };
  await api.lang<AnyApiWord>("/word", "POST", { as: ancestor }, { ...clientFields(word), descendants });
  cache.delete(descent.ancestor);
  changed();
}
