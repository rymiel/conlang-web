import { IconName, Intent } from "@blueprintjs/core";
import { Dispatch, FC, ReactElement, ReactNode, SetStateAction } from "react";
import { Params } from "react-router-dom";

import { ApiClient } from "../api";
import {
  AnyApiWord,
  ApiConfig,
  ApiData,
  ApiMeaning,
  ApiSection,
  ApiWord,
  LangWordFields,
  ServerField,
} from "../apiTypes";
import { KeyValue } from "../config";
import { GenerationInstance } from "../lang/generation";
import { Flags } from "../lang/pipeline/run";
import { PipelineSet, WordTransform } from "../lang/pipeline/set";
import { type Collocations } from "./collocations";
import { type Conversions } from "./conversions";
import { type CoordinateSet } from "./coordinates";
import { type StatsConfig } from "./frequency";
import { type LabelGroup } from "./labels";
import { LanguageId } from "./languages";
import { type RelatedLanguage } from "./related";
import { type SearchKeyword, type SearchKeywords, type SearchResult } from "./search";

export interface OptionalEntryFields {
  script?: string;
  class?: string | null;
}

export interface LangEntryFields extends OptionalEntryFields {}

/** An entry of any language, without the current site's own fields. */
export interface AnyEntry extends Omit<AnyApiWord, "meanings" | "sections"> {
  link: string;
  /** The id of the entry's part heading on its word page. */
  anchor: string;
  index: number;
  stored: AnyApiWord;

  meanings: Meaning[];
  sections: ApiSection[];

  /** Phonemic IPA transcription (broad) / ... / */
  phonemic: string;
  /** Phonetic IPA transcription (narrow) [ ... ] */
  phonetic?: string;
}

export interface Entry extends AnyEntry, LangWordFields, LangEntryFields {
  stored: ApiWord;
}

export interface Meaning extends Omit<ApiMeaning, "sections"> {
  sections: ApiSection[];
}

/** The site's data, the same object for a whole data load. */
export interface LangData {
  readonly entries: readonly Entry[];
  readonly config: LangConfigData;
  readonly etag: string | undefined;
  readonly conversions: Conversions<Entry>;
  readonly collocations: Collocations<Entry>;
  /** The languages this one descends from or into (`DESCENT`), loaded with it; `null` if one failed to load. */
  readonly related: ReadonlyMap<LanguageId, RelatedLanguage | null>;
  /** Whether the word page generates an Etymology for the entry (`hasOrigin`). */
  readonly hasOrigin: (entry: Entry) => boolean;
  readonly keywords: SearchKeywords<Entry>;
  readonly search: (query: string) => SearchResult<Entry>;
  readonly refresh: () => Promise<void>;
}

export interface LangConfigData {
  config: ApiConfig;
  generation: GenerationInstance;
  abbreviations: KeyValue;
  parts: KeyValue;
  labels: readonly LabelGroup[];
  coordinates: readonly CoordinateSet[];
  /** The URL of the grammar docs PDF, or empty. */
  docs: string;
  stats: StatsConfig;
  pipelines: PipelineSet;
  phonemic: (sentence: string, flags?: Flags) => string;
  phonetic?: (sentence: string, flags?: Flags) => string;
  script?: (sentence: string) => string;
  /** One of the site's entry points (`entryPoints`), including `phonemic` and `phonetic`; throws for any other name. */
  transform: (name: string) => WordTransform;
}

export type DerivedFields = LangEntryFields;

/** A word's stored fields, as the client sends them. */
export type WordFields = Omit<ApiWord, ServerField>;

export type MeaningFields = Omit<ApiMeaning, ServerField>;

export type SectionFields = Omit<ApiSection, ServerField>;

export interface WordFormProps {
  readonly value: WordFields;
  readonly onChange: Dispatch<SetStateAction<WordFields>>;
  /** The preview entry, derived from the draft. */
  readonly entry: Entry;
}

export type BasicWord = Pick<ApiWord, "lemma" | "part">;

export interface ReverseResult {
  readonly items: readonly ReactNode[];
  readonly entries: readonly Entry[];
}

export interface ReverseLookup {
  readonly formsCount: string;
  readonly controls?: ReactElement;
  readonly lookup: (query: string) => ReverseResult;
}

export interface EntryStatus {
  readonly icon: IconName;
  readonly intent: Intent;
  readonly title: string;
  readonly label: string;
}

export interface ValidationCandidate {
  readonly key: string;
  readonly label: string;
  readonly word: string;
  readonly link?: string;
  readonly entry?: BasicWord;
}

export type SlotValues = Readonly<Record<string, string>>;

/** A site-only page for logged-in users, listed in the private menu. */
export interface PrivatePage {
  readonly path: string;
  readonly title: string;
  readonly icon: IconName;
  readonly element: ReactElement;
}

export interface RouteHandle {
  readonly title: string | ((params: Params) => string | undefined);
}

export interface RowInput {
  readonly key: string;
  readonly text: string;
  readonly entry: BasicWord;
}

export interface PipelineInput {
  readonly name: string;
  readonly get: () => readonly RowInput[];
}

export type PipelineInputs = Readonly<Record<string, PipelineInput>>;

export type DeriveFields = (word: ApiWord) => DerivedFields;

/** `deriveFields` may be left out while the language's derived fields are all optional. */
type DeriveFieldsOption = object extends LangEntryFields
  ? { readonly deriveFields?: DeriveFields }
  : { readonly deriveFields: DeriveFields };

export type SiteDefinition = SiteOptions & DeriveFieldsOption;

interface SiteOptions {
  readonly id: LanguageId;
  readonly privatePages?: readonly PrivatePage[];
  /** The site's own stats sections, after cwc's syllables and parts. */
  readonly statsSections?: readonly FC[];
  /** The site's inputs for its own stored fields, in the word form. */
  readonly WordForm?: FC<WordFormProps>;
  /** The stored keys `WordForm` edits, which Details leaves out. */
  readonly wordFormKeys?: readonly (keyof WordFields)[];
  /** What keeps the draft from saving. */
  readonly draftProblems?: (draft: WordFields) => readonly string[];
  /** Adjusts the draft after its part changes from `from`. */
  readonly onPartChange?: (draft: WordFields, from: string) => WordFields;
  /** Read-only lines in the edit page's header, never on the word page. */
  readonly HeaderDetails?: FC<{ entry: Entry }>;
  /** What an entry's `class` is called, as in "Noun (pattern 3)". */
  readonly classLabel?: string;
  readonly entryStatus?: (entry: Entry) => readonly EntryStatus[];
  readonly EntryContent?: FC<{ entry: Entry }>;
  readonly useReverseLookup?: (entries: readonly Entry[]) => ReverseLookup;
  readonly useValidationCandidates?: () => readonly ValidationCandidate[];
  /** The pipelines the site's own code runs by name, which the Pipelines editor previews as entry points. */
  readonly entryPoints?: readonly string[];
  /** Additional inputs which can be used for pipeline previewing */
  readonly usePipelineInputs?: () => PipelineInputs;
  /** Keywords the site adds to the search syntax, after the built-in ones. */
  readonly searchKeywords?: readonly SearchKeyword[];
  /** The native script of a sentence, shown beside the romanization. */
  readonly script?: (sentence: string) => string;
}

export interface Site extends Required<Omit<SiteDefinition, "deriveFields" | "script">> {
  readonly language: string;
  readonly tag: string;
  readonly hasReverseLookup: boolean;
  readonly api: ApiClient;
  readonly transformConfig: (config: ApiConfig) => LangConfigData;
  readonly deriveEntry: (lang: LangConfigData, word: ApiWord) => Pick<Entry, "phonemic" | "phonetic"> & LangEntryFields;
  readonly transformDictionary: (lang: LangConfigData, data: ApiData) => Entry[];
}
