import { defineSite } from "@rymiel/conlang-web-components";

import { deriveFields } from "lang/dictionary";
import { entryStatus, queryFields, WordForm } from "lang/entry";
import { SEARCH_KEYWORDS } from "lang/modern";
import { STATS_SECTIONS } from "lang/stats";
import CorrespondencePage from "page/CorrespondencePage";

export const SITE = defineSite({
  id: "proto-fengrim",
  deriveFields,
  privatePages: [
    { path: "/correspondence", title: "Correspondence", icon: "comparison", element: <CorrespondencePage /> },
  ],
  statsSections: STATS_SECTIONS,
  WordForm,
  wordFormKeys: ["modern"],
  queryFields,
  entryStatus,
  entryPoints: ["romanize", "fengrim"],
  searchKeywords: SEARCH_KEYWORDS,
});
