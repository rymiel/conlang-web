import { pipelineSyllables, SlotValues, useData } from "@rymiel/conlang-web-components";

export interface Rhyme {
  readonly initial: string;
  readonly vowel: string;
  readonly tone: string;
  readonly final: string;
}

const KEYS = ["initial", "vowel", "tone", "final"] as const;

function partsToRhyme({ initial, vowel, tone, final }: SlotValues): Rhyme {
  return { initial, vowel, tone, final };
}

export function useRhymes(): Rhyme[] {
  const { entries, config } = useData();
  const syllables = pipelineSyllables(config);

  const map = new Map<string, Rhyme>();
  for (const entry of entries) {
    for (const rhyme of syllables(entry.lemma).map(partsToRhyme)) {
      map.set(KEYS.map((key) => rhyme[key]).join("|"), rhyme);
    }
  }

  return [...map.values()];
}
