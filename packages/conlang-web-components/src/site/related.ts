import { createApiClient } from "../api";
import { ApiData, ApiWord, clientFields } from "../apiTypes";
import { noLanguageConfig } from "./define";
import { Descent, displayLemma, LanguageId, LanguageInfo, LANGUAGES } from "./languages";
import { linkOf } from "./lineage";
import { showError } from "./toast";
import { createTransformConfig, transformEntries } from "./transform";
import { BaseEntry, FullEntry, LangConfigData } from "./types";

export type RelatedEntry = BaseEntry & Pick<FullEntry, "disp" | "phonemic" | "phonetic">;

export type RelatedConfig = Pick<LangConfigData, "config" | "parts" | "docs" | "pipelines" | "phonemic" | "phonetic">;

export interface RelatedLanguage {
  readonly id: LanguageId;
  readonly language: LanguageInfo;
  readonly entries: readonly RelatedEntry[];
  readonly config: RelatedConfig;
  readonly etag: string | undefined;
}

export type RelatedLoader = (id: LanguageId) => Promise<RelatedLanguage | null>;

const transformConfig = createTransformConfig(noLanguageConfig);

function fetchData(id: LanguageId): Promise<ApiData> {
  return createApiClient({ language: LANGUAGES[id].api }).lang<ApiData>("/data");
}

function transformRelated(id: LanguageId, data: ApiData): RelatedLanguage {
  const language = LANGUAGES[id];
  const config = transformConfig(data.config ?? {});
  const entries = transformEntries(data, (word) => ({
    disp: displayLemma(language, word.lemma),
    phonemic: config.phonemic(word.lemma),
    phonetic: config.phonetic(word.lemma),
  })).map((entry) => ({ ...entry, link: language.url + entry.link }));
  return { id, language, entries, config, etag: data.etag };
}

async function settle(id: LanguageId, data: Promise<ApiData>): Promise<RelatedLanguage | null> {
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

export const loadRelated: RelatedLoader = (id) => {
  let promise = cache.get(id);
  if (promise === undefined) {
    promise = settle(id, fetchData(id));
    cache.set(id, promise);
  }
  return promise;
};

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
  const api = createApiClient({ language: language.api });
  const data = await api.lang<ApiData>("/data");
  const word = data.words.find((w) => w.hash === ancestor);
  if (word === undefined) {
    throw new Error(`Couldn't link the new word: ${language.name} has no word ${ancestor}`);
  }
  if (linkOf(word, descent.field) !== undefined) {
    throw new Error(
      `Couldn't link the new word: ${language.name} ${displayLemma(language, word.lemma)} is already linked`,
    );
  }
  await api.lang<ApiWord>("/word", "POST", { as: ancestor }, { ...clientFields(word), [descent.field]: descendant });
  cache.delete(descent.ancestor);
  changed();
}
