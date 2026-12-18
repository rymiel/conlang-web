import { type LanguageId } from "./site/languages";

export interface ApiUser {
  name: string;
}

export interface ApiBase {
  hash: string;
  created_at: string;
  updated_at: string;
}

export interface LangWordFields {}

/** A link to a descendant language's word. `expected` marks it irregular. */
export interface DescentLink {
  word: string;
  expected?: string;
}

/** Each descendant language's word: a link, `null` for none, or no key for unknown. */
export type Descendants = { [id in LanguageId]?: DescentLink | null };

export interface CollocationMember {
  word: string;
  meaning: string;
}

/** A word's labels: a label name per word group of the `labels` config key. */
export type WordLabels = { [group: string]: string };

/** A stored word of any language, without the current site's own fields. */
export interface AnyApiWord extends ApiBase {
  lemma: string;
  part: string;
  obsolete?: boolean;
  gloss?: string;
  labels?: WordLabels;
  descendants?: Descendants;
  /** Purposefully not linked to an ancestor. */
  inherited?: false;
  /** The entry with the same lemma this one was converted from, as another part of speech. */
  convertedFrom?: string;
  /** A collocation's words, each with the meaning it uses. */
  members?: CollocationMember[];
  meanings: string[];
  sections: string[];
}

export interface ApiWord extends AnyApiWord, LangWordFields {}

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

export interface ApiData<W extends AnyApiWord = ApiWord> {
  words: W[];
  meanings: ApiMeaning[];
  sections: ApiSection[];
  etag?: string;
  config?: ApiConfig;
}
