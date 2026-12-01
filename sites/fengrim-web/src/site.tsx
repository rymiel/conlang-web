import { defineSite } from "@rymiel/conlang-web-components";

import { deriveFields } from "lang/dictionary";
import { useReverseLookup } from "lang/reverse";
import { STATS_SECTIONS } from "lang/stats";

export const SITE = defineSite({
  id: "fengrim",
  deriveFields,
  statsSections: STATS_SECTIONS,
  useReverseLookup,
});
