import { useMemo } from "react";

import { hasLetter, phraseWords } from "../lang/word";
import { useData } from "./context";
import { BasicWord, LangConfigData, ValidationCandidate } from "./types";

export interface Failure {
  readonly candidate: ValidationCandidate;
  readonly message: string;
  /** The check that failed. */
  readonly check: string;
}

/** What fails the pipelines' checks, each word with its part's flags, in candidate order. */
export function validate(candidates: readonly ValidationCandidate[], lang: LangConfigData): Failure[] {
  return candidates.flatMap((candidate) => {
    const failures = new Map<string, Failure>();
    const flags = candidate.entry === undefined ? {} : lang.pipelines.partFlags(candidate.entry.part);
    for (const word of phraseWords(candidate.word).filter(hasLetter)) {
      for (const { check, message } of lang.pipelines.check(word, flags)) {
        if (!failures.has(check)) failures.set(check, { candidate, message, check });
      }
    }
    return [...failures.values()];
  });
}

export function useWordValidity(lemma: string, part?: string): readonly string[] {
  const { config } = useData();
  return useMemo(() => {
    const entry: BasicWord | undefined = part === undefined ? undefined : { lemma, part };
    const candidate = { key: lemma, label: `"${lemma}"`, word: lemma, entry };
    return validate([candidate], config).map((f) => f.message);
  }, [config, lemma, part]);
}
