import { IconName, Intent } from "@blueprintjs/core";
import { Dispatch, FC, ReactElement, ReactNode, SetStateAction } from "react";
import { Params, RouteObject } from "react-router-dom";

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
import { Flags, PipelineSet } from "../lang/pipeline";
import { LanguageId } from "./languages";
import { type RelatedLanguage } from "./related";
import { type SearchKeyword } from "./search";

export interface OptionalEntryFields {
  script?: string;
  class?: string | null;
}

export interface LangEntryFields extends OptionalEntryFields {}

export interface LangConfigFields {}

/** An entry of any language, without the current site's own fields. */
export interface AnyEntry extends Omit<AnyApiWord, "meanings" | "sections"> {
  link: string;
  index: number;
  stored: AnyApiWord;

  meanings: Meaning[];
  sections: ApiSection[];

  disp: string;
  /** Phonemic IPA transcription (broad) / ... / */
  phonemic: string;
  /** Phonetic IPA transcription (narrow) [ ... ] */
  phonetic: string;
}

export interface Entry extends AnyEntry, LangWordFields, LangEntryFields {
  stored: ApiWord;
}

export interface Meaning extends Omit<ApiMeaning, "sections"> {
  sections: ApiSection[];
}

export interface LangData {
  readonly entries: readonly Entry[];
  readonly config: LangConfigData;
  /** The languages this one descends from or into (`DESCENT`), loaded with it; `null` if one failed to load. */
  readonly related: ReadonlyMap<LanguageId, RelatedLanguage | null>;
  readonly refresh: () => Promise<void>;
}

export interface LangConfigData extends LangConfigFields {
  config: ApiConfig;
  generation: GenerationInstance;
  abbreviations: KeyValue;
  parts: KeyValue;
  docs: string;
  pipelines: PipelineSet;
  phonemic: (sentence: string, flags?: Flags) => string;
  phonetic: (sentence: string, flags?: Flags) => string;
  script?: (sentence: string) => string;
}

export type LanguageConfig = Pick<LangConfigData, "script"> & LangConfigFields;

export type DerivedFields = Partial<Pick<Entry, "disp">> & LangEntryFields;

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

export type GeneratedField = readonly [name: string, value: ReactNode];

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
  readonly href?: string;
}

export interface ValidationCandidate {
  readonly key: string;
  readonly label: string;
  readonly word: string;
  readonly link?: string;
  readonly entry?: BasicWord;
}

export type ValidationFailure = readonly [candidate: ValidationCandidate, reason: string];

export type SlotValues = Readonly<Record<string, string>>;

export interface SyllableSlot {
  readonly key: string;
  readonly name: string;
  readonly size: number;
}

export type MenuLink = readonly [slug: string, name: string];

export interface RouteHandle {
  readonly title: string | ((params: Params) => string | undefined);
}

export type LanguageConfigFunction = (config: ApiConfig, pipelines: PipelineSet) => LanguageConfig;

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

export interface BaseSiteDefinition {
  readonly id: LanguageId;
  readonly deriveFields: (word: ApiWord, lang: LangConfigData) => DerivedFields;
  readonly menuLinks: readonly MenuLink[];
  readonly privateMenuLinks: readonly MenuLink[];
  readonly routes?: readonly RouteObject[];
  readonly statsSections: readonly FC[];
  readonly generatedFields?: (entry: Entry) => readonly GeneratedField[];
  /** The site's inputs for its own stored fields, in the word form. */
  readonly WordForm?: FC<WordFormProps>;
  /** The stored keys `WordForm` edits, which Details leaves out. */
  readonly wordFormKeys?: readonly (keyof LangWordFields)[];
  /** What keeps the draft from saving. */
  readonly draftProblems?: (draft: WordFields) => readonly string[];
  /** Adjusts the draft after its part changes from `from`. */
  readonly onPartChange?: (draft: WordFields, from: string) => WordFields;
  /** Read-only lines in the edit page's header, never on the word page. */
  readonly HeaderDetails?: FC<{ entry: Entry }>;
  /** The site's own fields a new word starts with, from the new page's query. */
  readonly queryFields?: (query: URLSearchParams) => Partial<LangWordFields>;
  readonly entryStatus?: (entry: Entry) => readonly EntryStatus[];
  readonly EntryContent?: FC<{ entry: Entry }>;
  readonly transcriptionFlags?: (word: BasicWord) => Flags;
  readonly useReverseLookup?: (entries: readonly Entry[]) => ReverseLookup;
  readonly useValidationCandidates?: () => readonly ValidationCandidate[];
  readonly validateLocal?: (candidates: readonly ValidationCandidate[], lang: LangConfigData) => ValidationFailure[];
  /** The pipelines the site's own code runs by name, which the Pipelines editor previews as entry points. */
  readonly entryPoints?: readonly string[];
  /** Additional inputs which can be used for pipeline previewing */
  readonly usePipelineInputs?: () => PipelineInputs;
  /** Keywords the site adds to the search syntax, after the built-in ones. */
  readonly searchKeywords?: readonly SearchKeyword[];
}

export type SiteDefinition = BaseSiteDefinition &
  (Partial<LangConfigFields> extends LangConfigFields
    ? { readonly languageConfig?: LanguageConfigFunction }
    : { readonly languageConfig: LanguageConfigFunction });

export interface Site extends Required<Omit<BaseSiteDefinition, "deriveFields" | "transcriptionFlags">> {
  readonly language: string;
  readonly tag: string;
  readonly api: ApiClient;
  readonly transformConfig: (config: ApiConfig) => LangConfigData;
  readonly deriveEntry: (
    lang: LangConfigData,
    word: ApiWord,
  ) => Pick<Entry, "disp" | "phonemic" | "phonetic"> & LangEntryFields;
  readonly transformDictionary: (lang: LangConfigData, data: ApiData) => Entry[];
}
