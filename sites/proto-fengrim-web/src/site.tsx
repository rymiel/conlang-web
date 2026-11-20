import { createApiClient, defineSite, RouteHandle, UserOnly } from "@rymiel/conlang-web-components";

import { languageConfig } from "lang/config";
import { deriveFields } from "lang/dictionary";
import { entryStatus, EXTRA_EDIT_FIELDS, generatedFields, useNewWordExtra } from "lang/entry";
import { STATS_SECTIONS } from "lang/stats";
import CorrespondencePage from "page/CorrespondencePage";

declare const WEB_VERSION: string;

export const SITE = defineSite({
  language: "Proto-Fengrim",
  tag: "x-pelf",
  api: createApiClient({ language: "proto-elf", version: WEB_VERSION }),
  languageConfig,
  deriveFields,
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
