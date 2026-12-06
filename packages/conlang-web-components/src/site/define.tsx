import { useMemo } from "react";

import { createApiClient } from "../api";
import { uri } from "../util";
import { useData } from "./context";
import { ReverseEntry } from "./display";
import { LANGUAGES } from "./languages";
import { descendancyOf, descentKeyword, descentStatus } from "./lineage";
import { createDeriveEntry, createTransformConfig, KNOWN_PIPELINES, transformEntries } from "./transform";
import {
  DerivedFields,
  DeriveFields,
  Entry,
  EntryStatus,
  PipelineInputs,
  ReverseLookup,
  ReverseResult,
  Site,
  SiteDefinition,
  ValidationCandidate,
} from "./types";

const NO_PIPELINE_INPUTS: PipelineInputs = {};
const OBSOLETE: EntryStatus = { icon: "cross", intent: "danger", title: "obsolete", label: "obsolete" };

function useDirectReverseLookup(entries: readonly Entry[]): ReverseLookup {
  const lookup = useMemo(
    () =>
      (query: string): ReverseResult => {
        const found = entries.filter((e) => e.lemma === query);
        return { items: found.map((entry) => <ReverseEntry key={entry.hash} entry={entry} />), entries: found };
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

/** Only the default while `DeriveFieldsOption` allows leaving it out, so every derived field is optional. */
const NO_DERIVED_FIELDS: DeriveFields = () => ({}) as DerivedFields;

export function defineSite({
  deriveFields = NO_DERIVED_FIELDS,
  entryStatus = () => [],
  transcriptionFlags = () => ({}),
  entryPoints = [],
  searchKeywords = [],
  script,
  ...site
}: SiteDefinition): Site {
  const language = LANGUAGES[site.id];
  const descendancy = descendancyOf(site.id);
  const declared = [...new Set([...KNOWN_PIPELINES, ...descendancy.map((d) => d.predict), ...entryPoints])];
  const statuses = (entry: Entry) => [
    ...entryStatus(entry),
    ...descendancy.map((d) => descentStatus(entry.stored, d.descendant)),
  ];
  const deriveEntry = createDeriveEntry(deriveFields, transcriptionFlags);
  return {
    privatePages: [],
    classLabel: "class",
    statsSections: [],
    WordForm: () => null,
    wordFormKeys: [],
    draftProblems: () => [],
    onPartChange: (draft) => draft,
    HeaderDetails: () => null,
    EntryContent: () => null,
    useReverseLookup: useDirectReverseLookup,
    useValidationCandidates: useEntryValidationCandidates,
    validateLocal: () => [],
    usePipelineInputs: () => NO_PIPELINE_INPUTS,
    ...site,
    searchKeywords: [...descendancy.map((d) => descentKeyword<Entry>(d.descendant)), ...searchKeywords],
    entryStatus: (entry) => (entry.obsolete ? [...statuses(entry), OBSOLETE] : statuses(entry)),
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
