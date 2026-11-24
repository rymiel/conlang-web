import { pipelineSyllables, SlotValues, useData } from "@rymiel/conlang-web-components";

export interface Rhyme {
  readonly initial: string;
  readonly vowel: string;
  readonly tone: string;
  readonly final: string;
}

const KEYS = ["initial", "vowel", "tone", "final"] as const;

function partsToRhyme(parts: SlotValues): Rhyme {
  return {
    initial: parts.initial ?? "∅",
    vowel: parts.vowel ?? "∅",
    tone: parts.tone ?? "∅",
    final: parts.final ?? "∅",
  };
}

export function useSyllableRhymes(): (phrase: string) => Rhyme[] {
  const { config } = useData();
  const syllables = pipelineSyllables(config);
  return (phrase) => syllables(phrase).map(partsToRhyme);
}

export function useRhymes(): Rhyme[] {
  const { entries } = useData();
  const syllables = useSyllableRhymes();

  const map = new Map<string, Rhyme>();
  for (const entry of entries) {
    for (const rhyme of syllables(entry.lemma)) {
      map.set(KEYS.map((key) => rhyme[key]).join("|"), rhyme);
    }
  }

  return [...map.values()];
}

export type RhymeMatch = Partial<Rhyme>;

export function rhymeMatchToString(
  match: RhymeMatch,
  { alwaysInitial = false, alwaysFinal = false }: { alwaysInitial?: boolean; alwaysFinal?: boolean } = {},
): string {
  let initial = match.initial ?? "";
  if (initial === "∅" && !alwaysInitial) initial = "";
  const vowel = match.vowel ?? "";
  const tone = match.tone ?? "";
  let final = match.final ?? "";
  if (final === "∅" && !alwaysFinal) final = "";
  const hyphen = match.initial === undefined || match.vowel === undefined ? "-" : "";
  return `${initial}${hyphen}${vowel}${tone}${final}`;
}

export function rhymeMatches(rhyme: Rhyme, match: RhymeMatch): boolean {
  for (const key of KEYS) {
    if (match[key] !== undefined && match[key] !== rhyme[key]) return false;
  }
  return true;
}

type Mutable<T> = {
  -readonly [P in keyof T]: T[P];
};

export function invertRhymeMatch(rhyme: Rhyme, match: RhymeMatch): Readonly<RhymeMatch> {
  const out: Mutable<RhymeMatch> = rhyme;
  for (const key of KEYS) {
    if (match[key] !== undefined) delete out[key];
  }
  return out;
}
