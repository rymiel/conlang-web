import { NULL_SIGN, PUNCTUATION } from "../lang/word";

/** Gusein-Zade's "broken stick": the expected share of each rank in an inventory of n values. They sum to 1. */
export function brokenStick(n: number): number[] {
  const shares: number[] = [];
  let tail = 0;
  for (let k = n; k >= 1; k--) {
    tail += 1 / k;
    shares[k - 1] = tail / n;
  }
  return shares;
}

export interface RankRow {
  readonly value: string;
  readonly count: number;
  readonly observed: number;
  readonly expected: number;
}

/** The values from most to least frequent, ties in value order, each with its observed and expected share. */
export function rankRows(counts: ReadonlyMap<string, number>): RankRow[] {
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const expected = brokenStick(counts.size);
  return [...counts]
    .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : a > b ? 1 : 0))
    .map(([value, count], i) => ({ value, count, observed: total === 0 ? 0 : count / total, expected: expected[i] }));
}

/** Half the summed difference between observed and expected shares: 0 is identical, 1 is disjoint. */
export function shapeDistance(rows: readonly RankRow[]): number {
  return rows.reduce((sum, row) => sum + Math.abs(row.observed - row.expected), 0) / 2;
}

const CORPUS_SEPARATOR = /[\s=_<>-]+/;
const CORPUS_PUNCTUATION = new RegExp(`[*${PUNCTUATION}${NULL_SIGN}]`, "g");

/** The words of an interlinear source line, each morpheme of a compound, clitic or infixed form on its own. */
export function corpusWords(source: string): string[] {
  return source
    .replace(CORPUS_PUNCTUATION, "")
    .toLowerCase()
    .split(CORPUS_SEPARATOR)
    .filter((word) => word !== "");
}

/** The config key `stats`. */
export interface StatsConfig {
  /** Categories that count several parts of the syllable check together, such as all consonants. */
  readonly categories: Readonly<Record<string, readonly string[]>>;
}

export const DEFAULT_STATS: StatsConfig = { categories: {} };

/** The counts of several parts added together. */
export function mergeCounts(counts: readonly ReadonlyMap<string, number>[]): Map<string, number> {
  const merged = new Map<string, number>();
  for (const map of counts) {
    for (const [value, count] of map) merged.set(value, (merged.get(value) ?? 0) + count);
  }
  return merged;
}
