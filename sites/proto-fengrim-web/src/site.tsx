import { defineSite } from "@rymiel/conlang-web-components";

import { SEARCH_KEYWORDS } from "lang/descent";
import { entryStatus, queryFields, WordForm } from "lang/entry";
import { STATS_SECTIONS } from "lang/stats";
import CorrespondencePage from "page/CorrespondencePage";

export const SITE = defineSite({
  id: "proto-fengrim",
  privatePages: [
    { path: "/correspondence", title: "Correspondence", icon: "comparison", element: <CorrespondencePage /> },
  ],
  statsSections: STATS_SECTIONS,
  WordForm,
  wordFormKeys: ["descendants"],
  queryFields,
  entryStatus,
  entryPoints: ["romanize", "fengrim"],
  searchKeywords: SEARCH_KEYWORDS,
});
