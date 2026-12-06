import { defineSite } from "@rymiel/conlang-web-components";

import { deriveFields } from "lang/dictionary";
import { draftProblems, EntryContent, HeaderDetails, onPartChange, WordForm } from "lang/entry";
import { usePipelineInputs } from "lang/inflEntries";
import { transcriptionFlags } from "lang/paradigm";
import { useReverseLookup } from "lang/reverse";
import { scriptMultiUnicode } from "lang/script";
import { STATS_SECTIONS } from "lang/stats";
import { useValidationCandidates, validateLocal } from "lang/validation";
import NumbersPage from "page/NumbersPage";

export const SITE = defineSite({
  id: "solerian",
  script: scriptMultiUnicode,
  deriveFields,
  classLabel: "pattern",
  transcriptionFlags,
  entryPoints: ["normalize"],
  privatePages: [{ path: "/numbers", title: "Numbers", icon: "numerical", element: <NumbersPage /> }],
  statsSections: STATS_SECTIONS,
  EntryContent,
  WordForm,
  wordFormKeys: ["irregular"],
  draftProblems,
  onPartChange,
  HeaderDetails,
  useReverseLookup,
  useValidationCandidates,
  validateLocal,
  usePipelineInputs,
});
