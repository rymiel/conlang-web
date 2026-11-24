import { createApiClient } from "../api";
import { ApiData } from "../apiTypes";
import { noLanguageConfig } from "./define";
import { displayLemma, LanguageId, LanguageInfo, LANGUAGES } from "./languages";
import { showError } from "./toast";
import { createTransformConfig, transformEntries } from "./transform";
import { BaseEntry, FullEntry, LangConfigData } from "./types";

export type RelatedEntry = BaseEntry & Pick<FullEntry, "disp" | "phonemic" | "phonetic">;

export type RelatedConfig = Pick<LangConfigData, "config" | "parts" | "pipelines" | "phonemic" | "phonetic">;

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
