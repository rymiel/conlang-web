import {
  BasicWord,
  LangConfigData,
  uri,
  useData,
  ValidationCandidate,
  ValidationFailure,
} from "@rymiel/conlang-web-components";
import { useMemo } from "react";

import { useInflEntries } from "lang/inflEntries";

function isAffix(lemma: string): boolean {
  return lemma.includes("-");
}

export function useValidationCandidates(): readonly ValidationCandidate[] {
  const { entries } = useData();
  const infl = useInflEntries();
  return useMemo(
    () => [
      ...entries
        .filter((e) => !isAffix(e.lemma))
        .map((e) => ({
          key: e.hash,
          label: `"${e.lemma}"`,
          word: e.lemma,
          link: uri`/reverse/${e.lemma}`,
          entry: e,
        })),
      ...infl
        .filter((i) => !i.old && !isAffix(i.word))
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

function normalizationFailure(entry: BasicWord, lang: LangConfigData): string | null {
  const norm = lang.transform("normalize")(entry.lemma, lang.pipelines.partFlags(entry.part));
  if (norm === entry.lemma) {
    return null;
  }

  return "not normalized";
}

export function validateLocal(candidates: readonly ValidationCandidate[], lang: LangConfigData): ValidationFailure[] {
  const fail: ValidationFailure[] = [];
  for (const c of candidates) {
    const reason = c.entry && normalizationFailure(c.entry, lang);
    if (reason) {
      fail.push([c, reason]);
    }
  }
  return fail;
}
