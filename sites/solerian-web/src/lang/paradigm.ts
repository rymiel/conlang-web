import { Flags } from "@rymiel/conlang-web-components";

export enum Paradigm {
  Noun = "Noun",
  Verb = "Verb",
  Pronoun = "Pronoun",
}

const SUFFIXES = {
  [Paradigm.Noun]: [
    [/([áà]t)$/, "1"],
    [/([áà]d)$/, "2"],
    [/([ií]à)$/, "3"],
    [/([áà]x)$/, "4"],
    [/([áà])$/, "5"],
    [/([eé]n)$/, "6"],
    [/(m)$/, "7"],
    [/([eé]l)$/, "8"],
    [/(r)$/, "9"],
  ],
  [Paradigm.Verb]: [
    [/(élus)$/, "1"],
    [/[n](las)$/, "2n"],
    [/[aeiouyàáéíóúý](las)$/, "2"],
    [/[nm](lud)$/, "3n"],
    [/[r](lud)$/, "3r"],
    [/(lud)$/, "3"],
    [/(s(n|m)[úu])$/, "4s"],
    [/((n|m)[úu])$/, "4"],
    [/((t|n|m)lus)$/, "5t"],
    [/r(lus)$/, "5r"],
    [/(lus)$/, "5"],
  ],
  [Paradigm.Pronoun]: [],
} as const;
export type Patterns = { readonly [P in Paradigm]: (typeof SUFFIXES)[P][number][1] };
export type AnyPattern<P extends Paradigm = Paradigm> = Patterns[P] | "X" | "?";

type PatternNames = readonly [cur: string, old: string, quant: string];
type PatternNameTable = {
  readonly [P in Paradigm]: { readonly [T in Patterns[P]]: PatternNames };
};
const PATTERN_NAME_TABLE: PatternNameTable = {
  [Paradigm.Noun]: {
    "1": ["1", "F1t", "Formerly feminine"],
    "2": ["2", "F1d", "Formerly feminine"],
    "3": ["3", "F2i", "Formerly feminine"],
    "4": ["4", "F2x", "Formerly feminine"],
    "5": ["5", "F2", "Formerly feminine"],
    "6": ["6", "M1", "Formerly masculine"],
    "7": ["7", "M2", "Formerly masculine"],
    "8": ["8", "N1", "Formerly neuter"],
    "9": ["9", "N2", "Formerly neuter"],
  },
  [Paradigm.Verb]: {
    "1": ["1", "I", "Intransitive continuous"],
    "2": ["2", "II", "Transformation"],
    "2n": ["2", "II", "Transformation"],
    "3": ["3", "III", "One-time action"],
    "3n": ["3n", "III", "One-time action"],
    "3r": ["3r", "III", "One-time action"],
    "4": ["4", "IV", "Adjective"],
    "4s": ["4s", "IV", "Adjective"],
    "5": ["5", "0", "Transitive continuous"],
    "5r": ["5r", "0", "Transitive continuous"],
    "5t": ["5t", "0", "Transitive continuous"],
  },
  [Paradigm.Pronoun]: {},
};
const EXCEPTIONAL_NAMES: PatternNames = ["X", "X", "Exceptional"];
const UNKNOWN_NAMES: PatternNames = ["?", "?", "Unknown"];

type UnknownPatternTable = { [T in Patterns[Paradigm]]?: PatternNames };

export function patternNames<P extends Paradigm>(paradigm: P, pattern: AnyPattern<P>): PatternNames;
export function patternNames<P extends Paradigm>(
  paradigm: P | null,
  pattern: AnyPattern<P> | null,
): PatternNames | null;
export function patternNames(paradigm: Paradigm | null, pattern: AnyPattern | null): PatternNames | null {
  if (paradigm === null || pattern === null) return null;
  if (pattern === "X") return EXCEPTIONAL_NAMES;
  if (pattern === "?") return UNKNOWN_NAMES;

  const x = (PATTERN_NAME_TABLE[paradigm] as UnknownPatternTable)[pattern];
  if (x === undefined) {
    throw new Error(`Pattern ${pattern} does not belong to paradigm ${paradigm}`);
  }
  return x;
}

export function paradigmOf(part: string): Paradigm | null {
  if (part.startsWith("N")) {
    return Paradigm.Noun;
  } else if (part.startsWith("V")) {
    return Paradigm.Verb;
  } else if (part === "pron.") {
    return Paradigm.Pronoun;
  } else {
    return null;
  }
}

export function determinePattern<P extends Paradigm>(word: string, paradigm: P | null): Patterns[P] | null;
export function determinePattern(word: string, paradigm: Paradigm | null): Patterns[Paradigm] | null {
  if (paradigm === null) return null;
  const suffixes = SUFFIXES[paradigm];
  for (const [suffix, t] of suffixes) {
    if (suffix.test(word)) {
      return t;
    }
  }
  return null;
}

export type SeparatedRoot = { match: RegExpExecArray; paradigm: Paradigm; type: Patterns[Paradigm] };
export function separateRoot(word: string, paradigm: Paradigm): SeparatedRoot | null {
  const classes = SUFFIXES[paradigm];
  for (const [suffix, type] of classes) {
    const match = suffix.exec(word);
    if (match != null) {
      return { match, paradigm, type };
    }
  }
  return null;
}

export function markStress(word: { part: string } | { original: { part: string } }): boolean {
  const part = "part" in word ? word.part : word.original.part;
  return !part.startsWith("NAME");
}

export function transcriptionFlags(word: { part: string }): Flags {
  return markStress(word) ? { stress: true } : { nostress: true };
}
