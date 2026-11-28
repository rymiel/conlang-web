import { defineSite, RouteHandle, UserOnly } from "@rymiel/conlang-web-components";

import { deriveFields } from "lang/dictionary";
import { entryStatus, generatedFields, queryFields, useNewWordExtra, WordForm } from "lang/entry";
import { SEARCH_KEYWORDS } from "lang/modern";
import { STATS_SECTIONS } from "lang/stats";
import CorrespondencePage from "page/CorrespondencePage";

export const SITE = defineSite({
  id: "proto-fengrim",
  deriveFields,
  menuLinks: [
    ["/", "Home"],
    ["/stats", "Stats"],
    ["/docs", "Docs"],
  ],
  privateMenuLinks: [
    ["/validate", "Validate"],
    ["/correspondence", "Correspondence"],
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
  WordForm,
  wordFormKeys: ["modern"],
  queryFields,
  entryStatus,
  useNewWordExtra,
  searchKeywords: SEARCH_KEYWORDS,
});
