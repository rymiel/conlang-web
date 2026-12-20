import { type WordLabels } from "../apiTypes";
import { type KeyValue } from "../config";
import { type PipelineSet } from "../lang/pipeline/set";
import { cached } from "../util";
import { setsOf } from "./coordinates";
import { type LabelGroup } from "./labels";
import { parseQuery, type QueryTerm } from "./searchQuery";
import { SectionTitle } from "./sections";
import { type Entry, type LangConfigData } from "./types";

/** `typed` in a query also matches `matches`. */
export type FoldTable = readonly (readonly [typed: string, matches: string])[];

export const FOLD_TABLE = "search";

export interface SearchableEntry {
  readonly lemma: string;
  readonly gloss?: string;
  readonly phonemic?: string;
  readonly phonetic?: string;
  /** Searched as part of every meaning's prefix. */
  readonly labels?: WordLabels;
  readonly meanings: readonly { readonly eng: string; readonly prefix?: string }[];
}

/** A keyword in the search syntax, such as a site's own. */
export type SearchKeyword<E = Entry> =
  | {
      readonly names: readonly string[];
      readonly kind: "text";
      readonly description: string;
      /** The texts the value is searched in. */
      readonly text: (entry: E) => readonly string[];
      /** Whether the fold table applies, as it should for conlang text. */
      readonly folds?: boolean;
    }
  | {
      readonly names: readonly string[];
      readonly kind: "value";
      readonly description: string;
      /** Each value the keyword takes; typed values ignore case and a trailing `.`. */
      readonly values: Readonly<Record<string, (entry: E) => boolean>>;
    };

/** What the help lists about a keyword. */
export interface KeywordHelp {
  readonly names: readonly string[];
  readonly description: string;
  /** The values of a value keyword. */
  readonly values?: readonly string[];
}

export interface SearchWarning {
  /** The term as typed. */
  readonly term: string;
  readonly message: string;
}

export interface SearchResult<E> {
  /** The matching entries in rank order, or `null` when nothing in the query searches for anything. */
  readonly entries: E[] | null;
  readonly warnings: readonly SearchWarning[];
}

type Field = "lemma" | "eng" | "prefix" | "gloss";

const BARE_FIELDS: ReadonlySet<Field> = new Set(["lemma", "eng", "prefix", "gloss"]);

const FIELD_KEYWORDS: readonly { names: readonly string[]; field: Field; description: string }[] = [
  { names: ["lemma", "l"], field: "lemma", description: "The headword." },
  { names: ["eng", "e"], field: "eng", description: "The English meanings." },
  { names: ["prefix"], field: "prefix", description: "The meanings' prefixes, such as transitive." },
  { names: ["gloss", "g"], field: "gloss", description: "The interlinear gloss label." },
];

type ResolvedKeyword<E> =
  | { readonly kind: "fields"; readonly fields: ReadonlySet<Field> }
  | { readonly kind: "text"; readonly index: number; readonly folds: boolean }
  | {
      readonly kind: "value";
      readonly name: string;
      readonly values: ReadonlyMap<string, (entry: E) => boolean>;
      readonly listed: readonly string[];
    };

export interface SearchKeywords<E> {
  readonly byName: ReadonlyMap<string, ResolvedKeyword<E>>;
  readonly texts: readonly ((entry: E) => readonly string[])[];
  readonly help: readonly KeywordHelp[];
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
  readonly phonemic: readonly string[];
  readonly phonetic: readonly string[];
  /** The texts of each text keyword, in the order of `SearchKeywords.texts`. */
  readonly texts: readonly (readonly string[])[];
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

type Target<E> =
  | {
      readonly kind: "fields";
      readonly fields: ReadonlySet<Field>;
      /** `null` when nothing is left of the value for the lemma, such as a lone `*`. */
      readonly lemma: Variants | null;
      readonly plain: Variants;
    }
  | {
      readonly kind: "strings";
      readonly strings: (entry: PreparedEntry<E>) => readonly string[];
      readonly pattern: Variants;
    };

interface TextTerm<E> {
  readonly kind: "text";
  readonly negated: boolean;
  readonly exact: boolean;
  readonly target: Target<E>;
}

interface ValueTerm<E> {
  readonly kind: "value";
  readonly negated: boolean;
  readonly test: (entry: E) => boolean;
}

type CompiledTerm<E> = TextTerm<E> | ValueTerm<E>;

interface Unit {
  readonly text: string;
  readonly base: string;
  readonly marks: readonly string[];
}

const UNIT = /\P{M}\p{M}*|\p{M}+/gu;
const MARK = /\p{M}/u;
const WORD_CHAR = String.raw`[\p{L}\p{M}\p{N}]`;
/** Skipped in a transcription value unless they're typed. */
const SUPRASEGMENTAL = "[ˈˌ.‿˥-˩]*";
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

/**
 * The regex source for a normalized value. With `skip`, for transcriptions, a value that isn't exact also skips
 * suprasegmentals.
 */
export function patternSource(value: string, exact: boolean, folds: FoldTable, skip = false): string {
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

  const pieces: string[] = [];
  for (let i = 0; i < parts.length;) {
    const matching = runs.filter(([typed]) => typed.every((unit, j) => parts[i + j]?.text === unit.text));
    if (matching.length > 0) {
      const length = matching[0][0].length;
      const alternatives = matching
        .filter(([typed]) => typed.length === length)
        .map(([, to]) => escape(to) + "\\p{M}*");
      pieces.push(
        `(?:${parts
          .slice(i, i + length)
          .map(lax)
          .join(skip ? SUPRASEGMENTAL : "")}|${alternatives.join("|")})`,
      );
      i += length;
    } else {
      pieces.push(lax(parts[i]));
      i += 1;
    }
  }
  return skip ? SUPRASEGMENTAL + pieces.join(SUPRASEGMENTAL) + SUPRASEGMENTAL : pieces.join("");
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

function variants(value: string, folds: FoldTable, skip = false): Variants {
  return {
    lax: pattern(patternSource(value, false, folds, skip)),
    exact: pattern(patternSource(value, true, folds)),
  };
}

function fieldsTarget<E>(value: string, fields: ReadonlySet<Field>, folds: FoldTable): Target<E> {
  const lemmaValue = value.replace(LEMMA_DECORATION, "");
  return {
    kind: "fields",
    fields,
    lemma: lemmaValue === "" ? null : variants(lemmaValue, folds),
    plain: variants(value, []),
  };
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

function valueKey(value: string): string {
  return normalize(value).replace(/\.$/, "");
}

export function searchKeywords<E>(keywords: readonly SearchKeyword<E>[] = []): SearchKeywords<E> {
  const byName = new Map<string, ResolvedKeyword<E>>();
  const texts: ((entry: E) => readonly string[])[] = [];
  const help: KeywordHelp[] = [];
  for (const { names, field, description } of FIELD_KEYWORDS) {
    for (const name of names) byName.set(name, { kind: "fields", fields: new Set([field]) });
    help.push({ names, description });
  }
  for (const keyword of keywords) {
    let resolved: ResolvedKeyword<E>;
    if (keyword.kind === "text") {
      resolved = { kind: "text", index: texts.length, folds: keyword.folds ?? false };
      texts.push(keyword.text);
      help.push({ names: keyword.names, description: keyword.description });
    } else {
      const listed = Object.keys(keyword.values);
      const values = new Map(Object.entries(keyword.values).map(([value, test]) => [valueKey(value), test]));
      resolved = { kind: "value", name: keyword.names[0], values, listed };
      help.push({ names: keyword.names, description: keyword.description, values: listed });
    }
    for (const name of keyword.names) byName.set(name.toLowerCase(), resolved);
  }
  return { byName, texts, help };
}

export interface KeywordEntry {
  readonly part: string;
  readonly class?: string | null;
  readonly labels?: WordLabels;
  readonly obsolete?: boolean;
  readonly gloss?: string;
  readonly sections: readonly { readonly title: string }[];
  readonly meanings: readonly { readonly prefix?: string; readonly sections: readonly { readonly title: string }[] }[];
}

const SECTION_VALUES = [
  SectionTitle.ETYMOLOGY,
  SectionTitle.USAGE,
  SectionTitle.TRANSLATION,
  SectionTitle.COORDINATE,
  SectionTitle.INSTEAD,
];

/** A value keyword for each word label group, by its name or `abbr`, unless the name is already a keyword's. */
function labelKeywords<E extends KeywordEntry>(
  labels: readonly LabelGroup[],
  taken: readonly SearchKeyword<E>[],
): SearchKeyword<E>[] {
  const names = new Set([...FIELD_KEYWORDS, ...taken].flatMap((k) => k.names));
  return labels
    .filter((group) => group.on === "word" && !names.has(group.name))
    .map((group) => ({
      names: [group.name],
      kind: "value",
      description: `The ${group.name} label.`,
      values: Object.fromEntries(
        group.labels.flatMap((label) => {
          const test = (e: E) => e.labels?.[group.name] === label.name;
          return label.abbr === undefined
            ? [[label.name, test]]
            : [
                [label.name, test],
                [label.abbr, test],
              ];
        }),
      ),
    }));
}

/** Sections the site builds itself rather than stores, which `has:` matches as if they were stored. */
export type GeneratedSections<E> = Partial<Record<SectionTitle, (entry: E) => boolean>>;

export function standardKeywords<E extends KeywordEntry>(
  entries: readonly E[],
  parts: KeyValue,
  generated: GeneratedSections<E> = {},
  labels: readonly LabelGroup[] = [],
): SearchKeyword<E>[] {
  const partKeys = [...new Set([...Object.keys(parts), ...entries.map((e) => e.part)])];
  const classes = [...new Set(entries.flatMap((e) => (e.class == null ? [] : [e.class])))].sort();
  const keywords: SearchKeyword<E>[] = [
    {
      names: ["part", "p"],
      kind: "value",
      description: "The part of speech.",
      values: Object.fromEntries(partKeys.map((part) => [part, (e: E) => e.part === part])),
    },
  ];
  if (classes.length > 0) {
    keywords.push({
      names: ["class"],
      kind: "value",
      description: "The class.",
      values: Object.fromEntries(classes.map((c) => [c, (e: E) => e.class === c])),
    });
  }
  keywords.push(
    {
      names: ["has"],
      kind: "value",
      description: "A section or value on the word or one of its meanings.",
      values: {
        ...Object.fromEntries(
          SECTION_VALUES.map((title) => [
            title,
            (e: E) =>
              e.sections.some((s) => s.title === title) ||
              e.meanings.some((m) => m.sections.some((s) => s.title === title)) ||
              generated[title]?.(e) === true,
          ]),
        ),
        prefix: (e: E) => e.meanings.some((m) => !!m.prefix),
        gloss: (e: E) => !!e.gloss,
        ...Object.fromEntries(
          labels
            .filter((group) => group.on === "word")
            .map((group) => [group.name, (e: E) => e.labels?.[group.name] !== undefined]),
        ),
      },
    },
    {
      names: ["is"],
      kind: "value",
      description: "A flag.",
      values: { obsolete: (e: E) => e.obsolete === true },
    },
  );
  return [...keywords, ...labelKeywords(labels, keywords)];
}

function transcriptions(text: string | undefined): string[] {
  return text === undefined || text === "" ? [] : [normalize(text)];
}

export function prepareSearch<E extends SearchableEntry>(
  entries: readonly E[],
  keywords: SearchKeywords<E> = searchKeywords(),
): PreparedSearch<E> {
  return {
    entries: entries.map((entry, order) => {
      const lemma = normalize(entry.lemma);
      const alternates = new Set<string>();
      for (const alternate of lemma.split(" / ")) {
        alternates.add(alternate.trim());
        alternates.add(alternate.trim().replace(AFFIX_HYPHENS, ""));
      }
      alternates.delete("");
      const wordLabels = Object.values(entry.labels ?? {});
      return {
        entry,
        order,
        lemma,
        alternates: [...alternates],
        gloss: entry.gloss ? normalize(entry.gloss) : null,
        meanings: entry.meanings.map((meaning) => {
          const eng = normalize(meaning.eng);
          const labels = [...wordLabels, ...(meaning.prefix ? [meaning.prefix] : [])];
          const prefix = labels.length === 0 ? null : normalize(labels.join(", "));
          return {
            eng,
            senses: senses(eng),
            prefix,
            labels: prefix?.split(",").map((label) => label.trim()) ?? [],
            whole: prefix === null ? eng : `${prefix} ${eng}`,
          };
        }),
        phonemic: transcriptions(entry.phonemic),
        phonetic: transcriptions(entry.phonetic),
        texts: keywords.texts.map((text) => text(entry).map(normalize)),
      };
    }),
  };
}

/** The best tier the value reaches in the fields, or `Infinity`. Used for relevance ordering. */
function fieldsTier(
  entry: PreparedEntry<unknown>,
  fields: ReadonlySet<Field>,
  lemma: Pattern | null,
  plain: Pattern,
): number {
  let best = Infinity;
  if (fields.has("lemma") && lemma !== null && lemma.any.test(entry.lemma)) {
    if (entry.alternates.some((a) => lemma.whole.test(a))) return 1;
    best = entry.alternates.some((a) => lemma.start.test(a)) ? 3 : lemma.wordStart.test(entry.lemma) ? 5 : 6;
  }
  if (fields.has("gloss") && entry.gloss !== null && plain.any.test(entry.gloss)) {
    best = Math.min(best, plain.whole.test(entry.gloss) ? 2 : 6);
  }
  for (const meaning of entry.meanings) {
    if (best <= 2) break;
    if (fields.has("eng") && plain.any.test(meaning.eng)) {
      if (meaning.senses.some((s) => plain.whole.test(s))) best = 2;
      else best = Math.min(best, plain.wholeWord.test(meaning.eng) ? 4 : plain.wordStart.test(meaning.eng) ? 5 : 6);
    }
    if (fields.has("prefix") && meaning.prefix !== null && best > 4 && plain.any.test(meaning.prefix)) {
      if (meaning.labels.some((l) => plain.whole.test(l))) best = 4;
      else best = Math.min(best, plain.wordStart.test(meaning.prefix) ? 5 : 7);
    }
  }
  return best;
}

/** Tiers for other texts, such as transcriptions: the whole text, its start, the start of a word, anywhere. */
function stringsTier(strings: readonly string[], pattern: Pattern): number {
  let best = Infinity;
  for (const text of strings) {
    if (!pattern.any.test(text)) continue;
    if (pattern.whole.test(text)) return 1;
    best = Math.min(best, pattern.start.test(text) ? 3 : pattern.wordStart.test(text) ? 5 : 6);
  }
  return best;
}

function tier<E>(entry: PreparedEntry<E>, target: Target<E>, exact: boolean): number {
  const variant = exact ? "exact" : "lax";
  if (target.kind === "strings") return stringsTier(target.strings(entry), target.pattern[variant]);
  return fieldsTier(entry, target.fields, target.lemma?.[variant] ?? null, target.plain[variant]);
}

function rank<E>(entry: PreparedEntry<E>, term: TextTerm<E>): number {
  if (term.exact) return tier(entry, term.target, true);
  const lax = tier(entry, term.target, false);
  if (lax === Infinity) return lax;
  return tier(entry, term.target, true) === lax ? lax : lax + 0.5;
}

/** 0: the words as a phrase in one field; 1: all of them in one field; 2: neither. */
function proximity<E>(entry: PreparedEntry<E>, words: readonly Target<E>[], phrase: Target<E>): number {
  const lemmaHas = (target: Target<E>) =>
    target.kind === "fields" && target.lemma !== null && target.lemma.lax.any.test(entry.lemma);
  const fieldHas = (field: string) => (target: Target<E>) =>
    target.kind === "fields" && target.plain.lax.any.test(field);
  const fields = [...entry.meanings.map((m) => m.whole), ...(entry.gloss === null ? [] : [entry.gloss])];
  if (lemmaHas(phrase) || fields.some((f) => fieldHas(f)(phrase))) return 0;
  if (words.every(lemmaHas) || fields.some((f) => words.every(fieldHas(f)))) return 1;
  return 2;
}

function compileTerm<E>(
  term: QueryTerm,
  { keywords, folds, phonetic }: SearchOptions<E>,
  warnings: SearchWarning[],
): CompiledTerm<E> | null {
  const value = normalize(term.value);
  const text = (target: Target<E>): TextTerm<E> => ({ kind: "text", negated: term.negated, exact: term.exact, target });

  if (term.form === "phonetic" && !phonetic) {
    warnings.push({ term: term.text, message: "this language has no phonetic transcription; use /…/." });
    return null;
  }
  if (term.form === "phonemic" || term.form === "phonetic") {
    const form = term.form;
    return text({ kind: "strings", strings: (e) => e[form], pattern: variants(value, folds, true) });
  }
  const keyword = term.keyword === null ? null : keywords.byName.get(term.keyword);
  if (keyword === undefined || keyword === null) return text(fieldsTarget(value, BARE_FIELDS, folds));

  switch (keyword.kind) {
    case "fields":
      return text(fieldsTarget(value, keyword.fields, folds));
    case "text": {
      const { index } = keyword;
      return text({
        kind: "strings",
        strings: (e) => e.texts[index],
        pattern: variants(value, keyword.folds ? folds : []),
      });
    }
    case "value": {
      const test = keyword.values.get(valueKey(term.value));
      if (test === undefined) {
        warnings.push({ term: term.text, message: `${keyword.name}: takes ${list(keyword.listed)}.` });
        return null;
      }
      return { kind: "value", negated: term.negated, test };
    }
  }
}

function list(values: readonly string[]): string {
  return values.length <= 1 ? values.join("") : `${values.slice(0, -1).join(", ")} or ${values[values.length - 1]}`;
}

export interface SearchOptions<E> {
  readonly folds: FoldTable;
  readonly keywords: SearchKeywords<E>;
  /** Whether the language has a `phonetic` pipeline. */
  readonly phonetic: boolean;
}

/** Prepares the entries (`prepare`) only for a query that searches for something. */
export function search<E>(prepare: () => PreparedSearch<E>, query: string, options: SearchOptions<E>): SearchResult<E> {
  const { folds, keywords } = options;
  const warnings: SearchWarning[] = [];
  const parsed = parseQuery(query, (name) => keywords.byName.has(name));
  const terms: CompiledTerm<E>[] = [];
  const words: Target<E>[] = [];
  const wordValues: string[] = [];
  for (const term of parsed) {
    const compiled = compileTerm(term, options, warnings);
    if (compiled === null) continue;
    terms.push(compiled);
    if (term.keyword === null && term.form === "word" && !term.negated && compiled.kind === "text") {
      words.push(compiled.target);
      wordValues.push(normalize(term.value));
    }
  }
  if (terms.length === 0) return { entries: null, warnings };
  const phrase = words.length > 1 ? fieldsTarget<E>(wordValues.join(" "), BARE_FIELDS, folds) : null;

  const hits: { entry: PreparedEntry<E>; proximity: number; score: number }[] = [];
  entries: for (const entry of prepare().entries) {
    let score = 0;
    for (const term of terms) {
      if (term.kind === "value") {
        if (term.test(entry.entry) === term.negated) continue entries;
      } else if (term.negated) {
        if (tier(entry, term.target, term.exact) !== Infinity) continue entries;
      } else {
        score += rank(entry, term);
        if (score === Infinity) continue entries;
      }
    }
    hits.push({ entry, proximity: phrase === null ? 0 : proximity(entry, words, phrase), score });
  }
  hits.sort((a, b) => a.proximity - b.proximity || a.score - b.score || a.entry.order - b.entry.order);
  return { entries: hits.map((hit) => hit.entry.entry), warnings };
}

/** A language's keywords: the standard ones, then `extra`. */
export function languageKeywords<E extends KeywordEntry & { readonly hash: string }>(
  entries: readonly E[],
  { parts, labels, coordinates }: Pick<LangConfigData, "parts" | "labels" | "coordinates">,
  extra: readonly SearchKeyword<E>[] = [],
  origin?: (entry: E) => boolean,
): SearchKeywords<E> {
  const generated: GeneratedSections<E> = {
    [SectionTitle.ETYMOLOGY]: origin,
    [SectionTitle.COORDINATE]: (e: E) => setsOf(coordinates, e.hash).length > 0,
  };
  return searchKeywords([...standardKeywords(entries, parts, generated, labels), ...extra]);
}

// Keyed by the entries alone, so it outlives a reload of only the related data: that changes only value keywords.
const preparedCache = new WeakMap<readonly object[], unknown>();

/** Searches a language's entries, preparing them on the first query that searches for something. */
export function languageSearch<E extends SearchableEntry>(
  entries: readonly E[],
  keywords: SearchKeywords<E>,
  pipelines: PipelineSet,
): (query: string) => SearchResult<E> {
  const prepare = () => cached(preparedCache, entries, () => prepareSearch(entries, keywords)) as PreparedSearch<E>;
  const options = { folds: foldTable(pipelines), keywords, phonetic: pipelines.has("phonetic") };
  return (query) => search(prepare, query, options);
}
