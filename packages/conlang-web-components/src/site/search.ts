import { useCallback } from "react";

import { type PipelineSet } from "../lang/pipeline";
import { cached } from "../util";
import { useData } from "./context";
import { FullEntry } from "./types";

/** `typed` in a query also matches `matches`. */
export type FoldTable = readonly (readonly [typed: string, matches: string])[];

export const FOLD_TABLE = "search";

export interface SearchableEntry {
  readonly lemma: string;
  readonly gloss?: string;
  readonly meanings: readonly { readonly eng: string; readonly prefix?: string }[];
}

interface PreparedMeaning {
  readonly eng: string;
  readonly senses: readonly string[];
  readonly prefix: string | null;
  readonly labels: readonly string[];
  /** prefix + text */
  readonly whole: string;
}

interface PreparedEntry<E> {
  readonly entry: E;
  readonly order: number;
  readonly lemma: string;
  /** The ` / ` alternates of the lemma, each as written and without affix hyphens. */
  readonly alternates: readonly string[];
  readonly gloss: string | null;
  readonly meanings: readonly PreparedMeaning[];
}

export interface PreparedSearch<E> {
  readonly entries: readonly PreparedEntry<E>[];
}

interface Pattern {
  readonly any: RegExp;
  readonly whole: RegExp;
  readonly start: RegExp;
  readonly wordStart: RegExp;
  readonly wholeWord: RegExp;
}

interface Variants {
  readonly lax: Pattern;
  readonly exact: Pattern;
}

interface CompiledTerm {
  /** `null` when nothing is left of the term for the lemma, such as a lone `*`. */
  readonly lemma: Variants | null;
  readonly plain: Variants;
}

interface Unit {
  readonly text: string;
  readonly base: string;
  readonly marks: readonly string[];
}

const UNIT = /\P{M}\p{M}*|\p{M}+/gu;
const MARK = /\p{M}/u;
const WORD_CHAR = String.raw`[\p{L}\p{M}\p{N}]`;
const LEMMA_DECORATION = /^[*√]+/;
const AFFIX_HYPHENS = /^-+|-+$/g;
const LEADING_TO = /^to (?:be )?/;

export function normalize(text: string): string {
  return text.normalize("NFD").toLowerCase();
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

function units(text: string): Unit[] {
  return Array.from(text.matchAll(UNIT), ([unit]) => {
    const chars = Array.from(unit);
    const marked = MARK.test(chars[0]);
    return { text: unit, base: marked ? "" : chars[0], marks: marked ? chars : chars.slice(1) };
  });
}

/** Reads the fold table from the pipelines, or an empty table if it doesn't exist. */
export function foldTable(pipelines: PipelineSet): FoldTable {
  const table = pipelines.table(FOLD_TABLE);
  const typed = table?.get("typed");
  const matches = table?.get("matches");
  if (typed === undefined || matches === undefined) return [];
  return typed
    .map((cell, i) => [normalize(cell), normalize(matches[i])] as const)
    .filter(([from, to]) => from !== "" && to !== "");
}

function markRequirements(marks: readonly string[]): string {
  return marks.map((mark) => `(?=\\p{M}*${escape(mark)})`).join("") + "\\p{M}*";
}

/** The regex source for a normalized value. */
export function patternSource(value: string, exact: boolean, folds: FoldTable): string {
  const parts = units(value);
  if (exact) return parts.map((unit) => `${escape(unit.text)}(?!\\p{M})`).join("");

  const letters = new Map<string, string[]>();
  const runs: (readonly [Unit[], string])[] = [];
  for (const [typed, matches] of folds) {
    const typedUnits = units(typed);
    if (typedUnits.length === 1 && typedUnits[0].marks.length === 0) {
      const list = letters.get(typed) ?? [];
      list.push(matches);
      letters.set(typed, list);
    } else {
      runs.push([typedUnits, matches]);
    }
  }
  runs.sort(([a], [b]) => b.length - a.length);

  const lax = (unit: Unit) => {
    if (unit.base === "") return unit.marks.map(escape).join("");
    const alternatives = [unit.base, ...(letters.get(unit.base) ?? [])].map(escape);
    const base = alternatives.length === 1 ? alternatives[0] : `(?:${alternatives.join("|")})`;
    return base + markRequirements(unit.marks);
  };

  let out = "";
  for (let i = 0; i < parts.length;) {
    const matching = runs.filter(([typed]) => typed.every((unit, j) => parts[i + j]?.text === unit.text));
    if (matching.length > 0) {
      const length = matching[0][0].length;
      const alternatives = matching
        .filter(([typed]) => typed.length === length)
        .map(([, to]) => escape(to) + "\\p{M}*");
      out += `(?:${parts
        .slice(i, i + length)
        .map(lax)
        .join("")}|${alternatives.join("|")})`;
      i += length;
    } else {
      out += lax(parts[i]);
      i += 1;
    }
  }
  return out;
}

function pattern(source: string): Pattern {
  const before = `(?<!${WORD_CHAR})`;
  return {
    any: new RegExp(source, "u"),
    whole: new RegExp(`^(?:${source})$`, "u"),
    start: new RegExp(`^(?:${source})`, "u"),
    wordStart: new RegExp(`${before}(?:${source})`, "u"),
    wholeWord: new RegExp(`${before}(?:${source})(?!${WORD_CHAR})`, "u"),
  };
}

function variants(value: string, folds: FoldTable): Variants {
  return { lax: pattern(patternSource(value, false, folds)), exact: pattern(patternSource(value, true, folds)) };
}

function compileTerm(value: string, folds: FoldTable): CompiledTerm {
  const lemmaValue = value.replace(LEMMA_DECORATION, "");
  return { lemma: lemmaValue === "" ? null : variants(lemmaValue, folds), plain: variants(value, []) };
}

/** A meaning's senses: split at commas outside parentheses, without parenthesized parts, with and without a leading "to". */
export function senses(eng: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of eng) {
    if (char === "(") depth++;
    if (char === ")") depth = Math.max(0, depth - 1);
    if (char === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  parts.push(current);
  const out = new Set<string>();
  for (const part of parts) {
    let sense = part;
    while (/\([^()]*\)/.test(sense)) sense = sense.replace(/\([^()]*\)/g, "");
    sense = sense.replace(/\s+/g, " ").trim();
    if (sense === "") continue;
    out.add(sense);
    const bare = sense.replace(LEADING_TO, "");
    if (bare !== "") out.add(bare);
  }
  return [...out];
}

export function prepareSearch<E extends SearchableEntry>(entries: readonly E[]): PreparedSearch<E> {
  return {
    entries: entries.map((entry, order) => {
      const lemma = normalize(entry.lemma);
      const alternates = new Set<string>();
      for (const alternate of lemma.split(" / ")) {
        alternates.add(alternate.trim());
        alternates.add(alternate.trim().replace(AFFIX_HYPHENS, ""));
      }
      alternates.delete("");
      return {
        entry,
        order,
        lemma,
        alternates: [...alternates],
        gloss: entry.gloss ? normalize(entry.gloss) : null,
        meanings: entry.meanings.map((meaning) => {
          const eng = normalize(meaning.eng);
          const prefix = meaning.prefix ? normalize(meaning.prefix) : null;
          return {
            eng,
            senses: senses(eng),
            prefix,
            labels: prefix?.split(",").map((label) => label.trim()) ?? [],
            whole: prefix === null ? eng : `${prefix} ${eng}`,
          };
        }),
      };
    }),
  };
}

/** The best tier the term reaches in the entry, or `Infinity`. Used for relevance ordering. */
function tier(entry: PreparedEntry<unknown>, lemma: Pattern | null, plain: Pattern): number {
  let best = Infinity;
  if (lemma !== null && lemma.any.test(entry.lemma)) {
    if (entry.alternates.some((a) => lemma.whole.test(a))) return 1;
    best = entry.alternates.some((a) => lemma.start.test(a)) ? 3 : lemma.wordStart.test(entry.lemma) ? 5 : 6;
  }
  if (entry.gloss !== null && plain.any.test(entry.gloss)) {
    best = Math.min(best, plain.whole.test(entry.gloss) ? 2 : 6);
  }
  for (const meaning of entry.meanings) {
    if (best <= 2) break;
    if (plain.any.test(meaning.eng)) {
      if (meaning.senses.some((s) => plain.whole.test(s))) best = 2;
      else best = Math.min(best, plain.wholeWord.test(meaning.eng) ? 4 : plain.wordStart.test(meaning.eng) ? 5 : 6);
    }
    if (meaning.prefix !== null && best > 4 && plain.any.test(meaning.prefix)) {
      if (meaning.labels.some((l) => plain.whole.test(l))) best = 4;
      else best = Math.min(best, plain.wordStart.test(meaning.prefix) ? 5 : 7);
    }
  }
  return best;
}

function rank(entry: PreparedEntry<unknown>, term: CompiledTerm): number {
  const lax = tier(entry, term.lemma?.lax ?? null, term.plain.lax);
  if (lax === Infinity) return lax;
  return tier(entry, term.lemma?.exact ?? null, term.plain.exact) === lax ? lax : lax + 0.5;
}

/** 0: the words as a phrase in one field; 1: all of them in one field; 2: neither. */
function proximity(entry: PreparedEntry<unknown>, terms: readonly CompiledTerm[], phrase: CompiledTerm): number {
  const lemmaHas = (term: CompiledTerm) => term.lemma !== null && term.lemma.lax.any.test(entry.lemma);
  const fields = [...entry.meanings.map((m) => m.whole), ...(entry.gloss === null ? [] : [entry.gloss])];
  if (lemmaHas(phrase) || fields.some((f) => phrase.plain.lax.any.test(f))) return 0;
  if (terms.every(lemmaHas) || fields.some((f) => terms.every((t) => t.plain.lax.any.test(f)))) return 1;
  return 2;
}

/** The matching entries in rank order, or `null` for an empty query. */
export function search<E>(prepared: PreparedSearch<E>, query: string, folds: FoldTable): E[] | null {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const terms = words.map((word) => compileTerm(word, folds));
  const phrase = words.length > 1 ? compileTerm(words.join(" "), folds) : null;

  const hits: { entry: PreparedEntry<E>; proximity: number; score: number }[] = [];
  for (const entry of prepared.entries) {
    let score = 0;
    for (const term of terms) {
      score += rank(entry, term);
      if (score === Infinity) break;
    }
    if (score === Infinity) continue;
    hits.push({ entry, proximity: phrase === null ? 0 : proximity(entry, terms, phrase), score });
  }
  hits.sort((a, b) => a.proximity - b.proximity || a.score - b.score || a.entry.order - b.entry.order);
  return hits.map((hit) => hit.entry.entry);
}

const preparedCache = new WeakMap<readonly FullEntry[], PreparedSearch<FullEntry>>();
const foldCache = new WeakMap<PipelineSet, FoldTable>();

/** Searches the entries with the site's fold table. */
export function useSearch(entries: readonly FullEntry[]): (query: string) => FullEntry[] | null {
  const { config } = useData();
  const prepared = cached(preparedCache, entries, () => prepareSearch(entries));
  const folds = cached(foldCache, config.pipelines, () => foldTable(config.pipelines));
  return useCallback((query: string) => search(prepared, query, folds), [prepared, folds]);
}
