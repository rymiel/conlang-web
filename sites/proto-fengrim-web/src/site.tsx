import { createApiClient, defineSite, RouteHandle, UserOnly } from "@rymiel/conlang-web-components";

import { languageConfig } from "lang/config";
import { deriveFields } from "lang/dictionary";
import { entryStatus, EXTRA_EDIT_FIELDS, generatedFields, useNewWordExtra } from "lang/entry";
import { legacyPipelines } from "lang/legacy";
import { STATS_SECTIONS } from "lang/stats";
import CorrespondencePage from "page/CorrespondencePage";

export const SITE = defineSite({
  language: "Proto-Fengrim",
  tag: "x-pelf",
  api: createApiClient({ language: "proto-elf" }),
  languageConfig,
  deriveFields,
  legacyPipelines,
  menuLinks: [
    ["/", "Home"],
    ["/stats", "Stats"],
    ["/docs", "Docs"],
  ],
  privateMenuLinks: [
    ["/validate", "Validate"],
    ["/correspondence", "Correspondence"],
    ["/sound_changes", "Sound Changes"],
    ["/pipelines", "Pipelines"],
    ["/generate", "Generate"],
    ["/config", "Config"],
  ],
  routes: [
    {
      path: "/correspondence",
      handle: { title: "Correspondence" } satisfies RouteHandle,
      element: <UserOnly error>
        <CorrespondencePage />
      </UserOnly>,
    },
  ],
  statsSections: STATS_SECTIONS,
  generatedFields,
  extraEditFields: EXTRA_EDIT_FIELDS,
  entryStatus,
  useNewWordExtra,
});
