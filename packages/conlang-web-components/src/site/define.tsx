import { Tag } from "@blueprintjs/core";
import { useMemo } from "react";
import { Link } from "react-router-dom";

import { createApiClient } from "../api";
import { uri } from "../util";
import { useData } from "./context";
import { LANGUAGES } from "./languages";
import { createDeriveEntry, createTransformConfig, KNOWN_PIPELINES, transformEntries } from "./transform";
import {
  FullEntry,
  LanguageConfig,
  ReverseLookup,
  ReverseResult,
  Site,
  SiteDefinition,
  ValidationCandidate,
} from "./types";

function Terminal({ entry }: { entry: FullEntry }) {
  const meaning = entry.meanings.map((m) => m.eng).join("; ");
  const tag = entry.obsolete && <Tag intent="danger">obsolete</Tag>;
  return <>
    <Link to={entry.link}>
      <i>{entry.disp}</i>
    </Link>
    : {tag} ({entry.part}) "{meaning}"
  </>;
}

function useDirectReverseLookup(entries: readonly FullEntry[]): ReverseLookup {
  const lookup = useMemo(
    () =>
      (query: string): ReverseResult => {
        const found = entries.filter((e) => e.lemma === query);
        return { items: found.map((entry) => <Terminal key={entry.hash} entry={entry} />), entries: found };
      },
    [entries],
  );

  return { formsCount: `${entries.length} lemmas`, lookup };
}

function useEntryValidationCandidates(): readonly ValidationCandidate[] {
  const { entries } = useData();
  return useMemo(
    () =>
      entries.map((e) => ({
        key: e.hash,
        label: `"${e.lemma}"`,
        word: e.lemma,
        link: uri`/reverse/${e.lemma}`,
        entry: e,
      })),
    [entries],
  );
}

export function noLanguageConfig(): LanguageConfig {
  return {} as LanguageConfig;
}

export function defineSite({
  languageConfig = noLanguageConfig,
  deriveFields,
  transcriptionFlags = () => ({}),
  entryPoints = [],
  ...site
}: SiteDefinition): Site {
  const language = LANGUAGES[site.id];
  const deriveEntry = createDeriveEntry(deriveFields, transcriptionFlags, language);
  return {
    routes: [],
    generatedFields: () => [],
    WordForm: () => null,
    wordFormKeys: [],
    draftProblems: () => [],
    onPartChange: (draft) => draft,
    HeaderDetails: () => null,
    queryFields: () => ({}),
    entryStatus: () => [],
    EntryContent: () => null,
    useReverseLookup: useDirectReverseLookup,
    useValidationCandidates: useEntryValidationCandidates,
    validateLocal: () => [],
    searchKeywords: [],
    usePipelineInputs: () => ({}),
    ...site,
    entryPoints: [...KNOWN_PIPELINES, ...entryPoints],
    language: language.name,
    tag: language.tag,
    api: createApiClient({ language: language.api }),
    transformConfig: createTransformConfig(languageConfig),
    deriveEntry,
    transformDictionary: (lang, d) => transformEntries(d, (word) => deriveEntry(lang, word)),
  };
}
