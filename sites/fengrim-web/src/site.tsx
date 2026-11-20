import { createApiClient, defineSite } from "@rymiel/conlang-web-components";

import { languageConfig } from "lang/config";
import { deriveFields } from "lang/dictionary";
import { generatedFields } from "lang/entry";
import { legacyPipelines } from "lang/legacy";
import { useReverseLookup } from "lang/reverse";
import { STATS_SECTIONS } from "lang/stats";

export const SITE = defineSite({
  language: "Fengrim",
  tag: "x-elf",
  api: createApiClient({ language: "elf" }),
  languageConfig,
  deriveFields,
  legacyPipelines,
  menuLinks: [
    ["/", "Home"],
    ["/reverse", "Reverse"],
    ["/stats", "Stats"],
    ["/docs", "Docs"],
    ["/translations", "Translations"],
  ],
  privateMenuLinks: [
    ["/validate", "Validate"],
    ["/sound_changes", "Sound Changes"],
    ["/pipelines", "Pipelines"],
    ["/generate", "Generate"],
    ["/config", "Config"],
  ],
  statsSections: STATS_SECTIONS,
  generatedFields,
  useReverseLookup,
});
