import { Tag } from "@blueprintjs/core";
import { useMemo } from "react";
import { Link } from "react-router-dom";

import { createApiClient } from "../api";
import { uri } from "../util";
import { useData } from "./context";
import { LANGUAGES } from "./languages";
import { createDeriveEntry, createTransformConfig, KNOWN_PIPELINES, transformEntries } from "./transform";
import {
  Entry,
  PipelineInputs,
  ReverseLookup,
  ReverseResult,
  Site,
  SiteDefinition,
  ValidationCandidate,
} from "./types";

const NO_PIPELINE_INPUTS: PipelineInputs = {};

function Terminal({ entry }: { entry: Entry }) {
  const meaning = entry.meanings.map((m) => m.eng).join("; ");
  const tag = entry.obsolete && <Tag intent="danger">obsolete</Tag>;
  return <>
    <Link to={entry.link}>
      <i>{entry.disp}</i>
    </Link>
    : {tag} ({entry.part}) "{meaning}"
  </>;
}

function useDirectReverseLookup(entries: readonly Entry[]): ReverseLookup {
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

export function defineSite({
  deriveFields,
  transcriptionFlags = () => ({}),
  entryPoints = [],
  script,
  ...site
}: SiteDefinition): Site {
  const language = LANGUAGES[site.id];
  const declared = [...KNOWN_PIPELINES, ...entryPoints];
  const deriveEntry = createDeriveEntry(deriveFields, transcriptionFlags, language);
  return {
    privatePages: [],
    statsSections: [],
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
    usePipelineInputs: () => NO_PIPELINE_INPUTS,
    ...site,
    entryPoints: declared,
    language: language.name,
    hasReverseLookup: site.useReverseLookup !== undefined,
    tag: language.tag,
    api: createApiClient(language.api),
    transformConfig: createTransformConfig(declared, script),
    deriveEntry,
    transformDictionary: (lang, d) => transformEntries(d, lang.parts, (word) => deriveEntry(lang, word)),
  };
}
