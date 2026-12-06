import { useMemo } from "react";

import { hasLetter, phraseWords } from "../lang/word";
import { useData, useSite } from "./context";
import { BasicWord, LangConfigData, Site, ValidationCandidate } from "./types";

export interface Failure {
  readonly candidate: ValidationCandidate;
  readonly message: string;
  /** The check that failed, or `null` for one of the site's own rules. */
  readonly check: string | null;
}

/** What fails the pipelines' checks and the site's own rules, each candidate's failures together. */
export function validate(
  candidates: readonly ValidationCandidate[],
  lang: LangConfigData,
  validateLocal: Site["validateLocal"],
): Failure[] {
  const local = validateLocal(candidates, lang).map(([candidate, message]) => ({ candidate, message, check: null }));
  const checks = candidates.flatMap((candidate) => {
    const failures = new Map<string, Failure>();
    const flags = candidate.entry === undefined ? {} : lang.pipelines.partFlags(candidate.entry.part);
    for (const word of phraseWords(candidate.word).filter(hasLetter)) {
      for (const { check, message } of lang.pipelines.check(word, flags)) {
        if (!failures.has(check)) failures.set(check, { candidate, message, check });
      }
    }
    return [...failures.values()];
  });
  const order = new Map(candidates.map((c, i) => [c.key, i]));
  return [...local, ...checks].sort((a, b) => order.get(a.candidate.key)! - order.get(b.candidate.key)!);
}

export function useWordValidity(lemma: string, part?: string): readonly string[] {
  const { validateLocal } = useSite();
  const { config } = useData();
  return useMemo(() => {
    const entry: BasicWord | undefined = part === undefined ? undefined : { lemma, part };
    const candidate = { key: lemma, label: `"${lemma}"`, word: lemma, entry };
    return validate([candidate], config, validateLocal).map((f) => f.message);
  }, [validateLocal, config, lemma, part]);
}
