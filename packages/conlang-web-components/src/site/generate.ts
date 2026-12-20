import { GenerationInstance } from "../lang/generation";

/**
 * One press of Generate. Only the generator's raw output is kept, so the lemmas, transcriptions and checks shown for
 * it always follow the current config.
 */
export interface Batch {
  readonly id: number;
  readonly syllables: number;
  /** The part whose flags the words were made and checked with, or `""` for none. */
  readonly part: string;
  readonly words: readonly string[];
  /** Words that failed a check when they were generated. */
  readonly rejected: readonly string[];
}

export interface BatchOptions {
  readonly count: number;
  readonly next: () => string;
  /** The lemma made from the generator's raw output, and whether it passes the checks. */
  readonly describe: (raw: string) => { readonly lemma: string; readonly valid: boolean };
  /** Lemmas generated before, which are skipped. */
  readonly seen: ReadonlySet<string>;
}

export const ATTEMPTS_PER_WORD = 10;
export const MAX_BATCHES = 50;

/**
 * Up to `count` valid words with lemmas not seen before, giving up after `ATTEMPTS_PER_WORD` attempts per word, with
 * the invalid ones met on the way, each lemma once.
 */
export function generateBatch({ count, next, describe, seen }: BatchOptions): Pick<Batch, "words" | "rejected"> {
  const words: string[] = [];
  const rejected: string[] = [];
  const lemmas = new Set(seen);
  for (let i = 0; i < count * ATTEMPTS_PER_WORD && words.length < count; i++) {
    const raw = next();
    const { lemma, valid } = describe(raw);
    if (lemmas.has(lemma)) continue;
    lemmas.add(lemma);
    (valid ? words : rejected).push(raw);
  }
  return { words, rejected };
}

/** How many times each message occurs, the most frequent first, ties in order of first occurrence. */
export function tally(messages: readonly string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const m of messages) counts.set(m, (counts.get(m) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === "string");

function isBatch(v: unknown): v is Batch {
  if (typeof v !== "object" || v === null) return false;
  const b = v as Record<string, unknown>;
  return (
    typeof b.id === "number" &&
    typeof b.syllables === "number" &&
    typeof b.part === "string" &&
    isStrings(b.words) &&
    isStrings(b.rejected)
  );
}

/** The stored history, newest first, or none if it's missing or malformed. */
export function readHistory(stored: string | null): Batch[] {
  if (stored === null) return [];
  try {
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) && parsed.every(isBatch) ? parsed : [];
  } catch {
    return [];
  }
}

/** Distinct raw words for previewing the `generate` pipeline, of one to three syllables. */
export function generatedSample(generation: GenerationInstance, count: number): string[] {
  const words = new Set<string>();
  for (let i = 0; i < count * ATTEMPTS_PER_WORD && words.size < count; i++) {
    words.add(generation.generateWord(1 + (i % 3)));
  }
  return [...words];
}
