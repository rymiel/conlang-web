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
}

const transformConfig = createTransformConfig(noLanguageConfig);

async function fetchRelated(id: LanguageId): Promise<RelatedLanguage> {
  const language = LANGUAGES[id];
  const data = await createApiClient({ language: language.api }).lang<ApiData>("/data");
  const config = transformConfig(data.config ?? {});
  const entries = transformEntries(data, (word) => ({
    disp: displayLemma(language, word.lemma),
    phonemic: config.phonemic(word.lemma),
    phonetic: config.phonetic(word.lemma),
  })).map((entry) => ({ ...entry, link: language.url + entry.link }));
  return { id, language, entries, config };
}

const cache = new Map<LanguageId, Promise<RelatedLanguage | null>>();

export function loadRelated(id: LanguageId): Promise<RelatedLanguage | null> {
  let promise = cache.get(id);
  if (promise === undefined) {
    promise = fetchRelated(id).catch((error: unknown) => {
      void showError(error);
      return null;
    });
    cache.set(id, promise);
  }
  return promise;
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
}
