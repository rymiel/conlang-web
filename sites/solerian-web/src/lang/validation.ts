import {
  BasicWord,
  LangConfigData,
  uri,
  useData,
  ValidationCandidate,
  ValidationFailure,
  WordTransform,
} from "@rymiel/conlang-web-components";
import { useMemo } from "react";

import { applyDestress } from "lang/inflection";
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
        })),
    ],
    [entries, infl],
  );
}

function normalizationFailure(entry: BasicWord, normalize: WordTransform): string | null {
  if (entry.part.includes("NAME")) {
    return null; // Skip onomatonyms for now
  }
  const norm = normalize(entry.lemma);
  if (entry.part === "conj." || entry.part === "postpos.") {
    // TODO(rymiel): special normalization for these words which are allowed to lack stress?
    if (norm.replaceAll("à", "a") === entry.lemma) {
      return null; // Allow conjunctions and postpositions to have no full vowels
    }
    if (applyDestress(norm) === entry.lemma) {
      return null; // Allow conjunctions and postpositions to not mark stress on the first syllable
    }
  }
  if (norm === entry.lemma) {
    return null;
  }

  return "not normalized";
}

export function validateLocal(candidates: readonly ValidationCandidate[], lang: LangConfigData): ValidationFailure[] {
  const fail: ValidationFailure[] = [];
  for (const c of candidates) {
    const reason = c.entry && normalizationFailure(c.entry, lang.normalize);
    if (reason) {
      fail.push([c, reason]);
    }
  }
  return fail;
}
