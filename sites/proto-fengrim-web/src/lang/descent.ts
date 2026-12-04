import { descentState, LANGUAGES, useData, type SearchKeyword } from "@rymiel/conlang-web-components";
import { useMemo } from "react";

export const FENGRIM = LANGUAGES.fengrim.url;

/** Runs one of the site's entry points on each word of a lemma. */
export function useEntryPoint(name: string): (lemma: string) => string {
  const { config } = useData();
  return useMemo(() => {
    const transform = config.transform(name);
    return (lemma) =>
      lemma
        .split(" ")
        .map((word) => transform(word))
        .join(" ");
  }, [config, name]);
}

export const SEARCH_KEYWORDS: readonly SearchKeyword[] = [
  {
    names: ["fengrim"],
    kind: "value",
    description: "The Fengrim word: linked (including irregular), irregular, none or unknown.",
    values: {
      linked: (e) => ["linked", "irregular"].includes(descentState(e.stored, "fengrim")),
      irregular: (e) => descentState(e.stored, "fengrim") === "irregular",
      none: (e) => descentState(e.stored, "fengrim") === "none",
      unknown: (e) => descentState(e.stored, "fengrim") === "unknown",
    },
  },
];
