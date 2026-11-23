import { useCallback, useMemo } from "react";

import { CheckFailure, PipelineSet } from "../lang/pipeline";
import { hasLetter, phraseWords } from "../lang/word";
import { useData, useSite } from "./context";
import { BasicWord, ValidationCandidate, ValidationFailure } from "./types";

export type CheckResult = readonly [candidate: ValidationCandidate, failure: CheckFailure];

export type Validate = (candidates: readonly ValidationCandidate[]) => ValidationFailure[];

export function runChecks(set: PipelineSet, candidates: readonly ValidationCandidate[]): CheckResult[] {
  return candidates.flatMap((c) => {
    const failures = new Map<string, CheckFailure>();
    for (const word of phraseWords(c.word).filter(hasLetter)) {
      for (const f of set.check(word)) if (!failures.has(f.check)) failures.set(f.check, f);
    }
    return [...failures.values()].map((f) => [c, f] as const);
  });
}

export function useValidate(): Validate {
  const { validateLocal } = useSite();
  const { config } = useData();

  return useCallback(
    (candidates) => {
      if (config.pipelines.errors.length > 0) throw new Error("The pipelines have errors, so the checks can't run.");
      const checks = runChecks(config.pipelines, candidates).map(([c, f]) => [c, f.message] as const);
      return [...validateLocal(candidates, config), ...checks];
    },
    [validateLocal, config],
  );
}

export function useWordValidity(sol: string, extra?: string): readonly string[] | null {
  const validate = useValidate();
  return useMemo(() => {
    const entry: BasicWord | undefined = extra === undefined ? undefined : { sol, extra };
    try {
      return validate([{ key: sol, label: `"${sol}"`, word: sol, entry }]).map(([, reason]) => reason);
    } catch {
      return null;
    }
  }, [validate, sol, extra]);
}
