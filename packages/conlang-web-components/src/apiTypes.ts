export interface ApiUser {
  name: string;
}

export interface ApiBase {
  hash: string;
  created_at: string;
  updated_at: string;
}

export interface LangWordFields {}

export interface ApiWord extends ApiBase, LangWordFields {
  lemma: string;
  part: string;
  obsolete?: boolean;
  gloss?: string;
  meanings: string[];
  sections: string[];
}

export interface ApiMeaning extends ApiBase {
  eng: string;
  prefix?: string;
  sections: string[];
}

export type ServerField = keyof ApiBase | "meanings" | "sections";

const SERVER_FIELDS: readonly string[] = ["hash", "created_at", "updated_at", "meanings", "sections"];

export function clientFields<T extends ApiBase>(record: T): Omit<T, ServerField> {
  return Object.fromEntries(Object.entries(record).filter(([key]) => !SERVER_FIELDS.includes(key))) as Omit<
    T,
    ServerField
  >;
}

export interface ApiSection extends ApiBase {
  title: string;
  content: string;
}

export interface ApiConfig {
  readonly [key: string]: unknown;
}

export interface ApiData {
  words: ApiWord[];
  meanings: ApiMeaning[];
  sections: ApiSection[];
  etag?: string;
  config?: ApiConfig;
}
