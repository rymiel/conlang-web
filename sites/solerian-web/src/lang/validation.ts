import {
  BasicWord,
  KeyValue,
  LangConfigData,
  shortPartName,
  uri,
  useData,
  ValidationCandidate,
  ValidationFailure,
  WordTransform,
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

function normalizationFailure(entry: BasicWord, normalize: WordTransform, parts: KeyValue): string | null {
  const flags = { [shortPartName(parts, entry.part)]: true };
  const norm = normalize(entry.lemma, flags);
  if (norm === entry.lemma) {
    return null;
  }

  return "not normalized";
}

export function validateLocal(candidates: readonly ValidationCandidate[], lang: LangConfigData): ValidationFailure[] {
  const fail: ValidationFailure[] = [];
  for (const c of candidates) {
    const reason = c.entry && normalizationFailure(c.entry, lang.transform("normalize"), lang.parts);
    if (reason) {
      fail.push([c, reason]);
    }
  }
  return fail;
}
