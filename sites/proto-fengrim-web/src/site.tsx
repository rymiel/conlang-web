import { defineSite } from "@rymiel/conlang-web-components";

import { STATS_SECTIONS } from "lang/stats";
import CorrespondencePage from "page/CorrespondencePage";

export const SITE = defineSite({
  id: "proto-fengrim",
  privatePages: [
    { path: "/correspondence", title: "Correspondence", icon: "comparison", element: <CorrespondencePage /> },
  ],
  statsSections: STATS_SECTIONS,
  entryPoints: ["fengrim"],
});
