import { defineSite, RouteHandle, UserOnly } from "@rymiel/conlang-web-components";

import { languageConfig } from "lang/config";
import { deriveFields } from "lang/dictionary";
import { draftProblems, EntryContent, generatedFields, HeaderDetails, onPartChange, WordForm } from "lang/entry";
import { usePipelineInputs } from "lang/inflEntries";
import { transcriptionFlags } from "lang/paradigm";
import { useReverseLookup } from "lang/reverse";
import { STATS_SECTIONS } from "lang/stats";
import { useValidationCandidates, validateLocal } from "lang/validation";
import NumbersPage from "page/NumbersPage";

export const SITE = defineSite({
  id: "solerian",
  languageConfig,
  deriveFields,
  transcriptionFlags,
  entryPoints: ["normalize"],
  menuLinks: [
    ["/", "Home"],
    ["/reverse", "Reverse"],
    ["/stats", "Stats"],
    ["/docs", "Docs"],
    ["/translations", "Translations"],
  ],
  privateMenuLinks: [
    ["/validate", "Validate"],
    ["/numbers", "Numbers"],
    ["/pipelines", "Pipelines"],
    ["/generate", "Generate"],
    ["/config", "Config"],
  ],
  routes: [
    {
      path: "/numbers",
      handle: { title: "Numbers" } satisfies RouteHandle,
      element: <UserOnly error>
        <NumbersPage />
      </UserOnly>,
    },
  ],
  statsSections: STATS_SECTIONS,
  generatedFields,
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
