import { uri, useData, ValidationCandidate } from "@rymiel/conlang-web-components";
import { useMemo } from "react";

import { useInflEntries } from "lang/inflEntries";

export function useValidationCandidates(): readonly ValidationCandidate[] {
  const { entries } = useData();
  const infl = useInflEntries();
  return useMemo(
    () => [
      ...entries
        .map((e) => ({
          key: e.hash,
          label: `"${e.lemma}"`,
          word: e.lemma,
          link: uri`/reverse/${e.lemma}`,
          entry: e,
        })),
      ...infl
        .filter((i) => !i.old)
        .map((i) => ({
          key: `"${i.original.hash}"-${i.form}`,
          label: `"${i.word}" (${i.form} of ${i.original.lemma})`,
          word: i.word,
          link: uri`/reverse/${i.word}`,
          entry: { lemma: i.word, part: i.original.part },
        })),
    ],
    [entries, infl],
  );
}
