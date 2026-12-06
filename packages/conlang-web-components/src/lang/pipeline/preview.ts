import { plural } from "../../util";
import { hasLetter, sentencePhrases } from "../word";
import { CallRecord, Flags, Trace, TraceStep } from "./run";
import { PipelineSet } from "./set";

interface EntryPoint {
  readonly name: string;
  /** The pipelines it runs through `@call`, directly or not. */
  readonly reach: ReadonlySet<string>;
}

/**
 * The pipelines the sites run by name, in config order: the `declared` ones that exist, every check's input, and
 * then, one at a time, the first pipeline that nothing unreached reaches from outside its own cycle.
 */
export function entryPoints(set: PipelineSet, declared: readonly string[]): EntryPoint[] {
  const reach = new Map(set.names.map((name) => [name, set.reach(name)]));
  const points = new Set<string>();
  const reached = new Set<string>();
  const add = (name: string) => {
    if (!set.has(name)) return;
    points.add(name);
    reached.add(name);
    for (const r of reach.get(name)!) reached.add(r);
  };
  for (const name of declared) add(name);
  for (const check of set.checks.values()) if (check.input !== null) add(check.input);
  for (;;) {
    const unreached = set.names.filter((n) => !reached.has(n));
    const root = unreached.find((n) =>
      unreached.every((other) => other === n || !reach.get(other)!.has(n) || reach.get(n)!.has(other)),
    );
    if (root === undefined) break;
    add(root);
  }

  return set.names.filter((n) => points.has(n)).map((name) => ({ name, reach: reach.get(name)! }));
}

/** A word the Results table runs, such as a lemma, with the part whose flags it runs with. */
interface InputRow {
  readonly key: string;
  readonly text: string;
  readonly entry: { readonly part: string };
}

export interface WordRun {
  readonly word: string;
  readonly trace: Trace | null;
  readonly end: string | null;
  readonly error: Error | null;
}

/** A word with no letters isn't run. */
function runWord(set: PipelineSet, name: string, word: string, flags: Flags): WordRun {
  if (!hasLetter(word)) return { word, trace: null, end: word, error: null };
  try {
    const trace = set.trace(name, word, flags);
    return { word, trace, end: trace.result, error: null };
  } catch (err) {
    return { word, trace: null, end: null, error: err instanceof Error ? err : new Error(String(err)) };
  }
}

export interface PhraseRun {
  readonly pipeline: string;
  readonly phrases: readonly (readonly WordRun[])[];
  readonly runs: readonly WordRun[];
  readonly end: string | null;
  readonly changes: number;
}

function joinPhrases(phrases: readonly (readonly string[])[]): string {
  return phrases.map((words) => words.join(" ")).join(" | ");
}

export function shownResult(run: PhraseRun): string {
  return joinPhrases(run.phrases.map((words) => words.map((w) => w.end ?? "?")));
}

function phraseRun(pipeline: string, phrases: readonly (readonly WordRun[])[]): PhraseRun {
  const runs = phrases.flat();
  const run = {
    pipeline,
    phrases,
    runs,
    end: null,
    changes: runs.reduce((n, r) => n + (r.trace?.steps.length ?? 0), 0),
  };
  return { ...run, end: runs.some((r) => r.end === null) ? null : shownResult(run) };
}

export function runPhrase(set: PipelineSet, name: string, phrase: string, flags: Flags): PhraseRun {
  return phraseRun(
    name,
    sentencePhrases(phrase).map((words) => words.map((w) => runWord(set, name, w, flags))),
  );
}

function leafResults(steps: readonly TraceStep[]): string[] {
  return steps.flatMap((s) => (s.calls === undefined ? [s.result] : leafResults(s.calls)));
}

export function wordKey(run: WordRun): string {
  return JSON.stringify([
    run.word,
    ...(run.trace === null ? [] : leafResults(run.trace.steps)),
    run.end,
    run.error?.message,
  ]);
}

export function phraseKey(run: PhraseRun | null): string {
  return run === null ? "" : run.runs.map(wordKey).join("\n");
}

/** One call of the pipeline, or what the row shows in its place. */
export type SubRow =
  | { readonly kind: "run"; readonly run: PhraseRun }
  | { readonly kind: "callerError"; readonly run: PhraseRun }
  | { readonly kind: "notCalled" };

export interface ResultRow {
  readonly key: string;
  readonly word: string;
  readonly subs: readonly SubRow[];
  /** The caller's result, for a step. */
  readonly end?: string | null;
}

function callRun(name: string, call: CallRecord): PhraseRun {
  return phraseRun(name, [
    [{ word: call.input, trace: { result: call.output, steps: call.steps }, end: call.output, error: null }],
  ]);
}

export function runRow(set: PipelineSet, name: string, caller: string | null, row: InputRow, flags: Flags): ResultRow {
  const { key, text } = row;
  if (caller === null) return { key, word: text, subs: [{ kind: "run", run: runPhrase(set, name, text, flags) }] };
  const subs: SubRow[] = [];
  let ends: string[][];
  try {
    ends = sentencePhrases(text).map((words) =>
      words.map((word) => {
        if (!hasLetter(word)) return word;
        const run = set.calls(caller, name, word, flags);
        subs.push(...run.calls.map((c) => ({ kind: "run" as const, run: callRun(name, c) })));
        return run.result;
      }),
    );
  } catch {
    return { key, word: text, subs: [{ kind: "callerError", run: runPhrase(set, caller, text, flags) }], end: null };
  }
  return { key, word: text, subs: subs.length === 0 ? [{ kind: "notCalled" }] : subs, end: joinPhrases(ends) };
}

type RowsFor = (caller: string | null) => readonly ResultRow[] | null;

/**
 * Each caller's rows, run the first time they're asked for, each with its part's flags in `set`; `null` for a caller the
 * set doesn't have.
 */
export function cachedRows(set: PipelineSet | null, name: string, inputs: readonly InputRow[]): RowsFor {
  const cache = new Map<string | null, readonly ResultRow[]>();
  return (caller) => {
    if (set === null || (caller !== null && !set.has(caller))) return null;
    let rows = cache.get(caller);
    if (rows === undefined) {
      rows = inputs.map((i) => runRow(set, name, caller, i, set.partFlags(i.entry.part)));
      cache.set(caller, rows);
    }
    return rows;
  };
}

interface RowPair {
  readonly draft: ResultRow;
  readonly saved: ResultRow;
}

export interface Comparison {
  readonly differing: readonly RowPair[];
  readonly changed: number;
  readonly total: number;
}

export function compareRows(
  rows: readonly ResultRow[],
  savedRows: readonly ResultRow[],
  step: boolean,
  resultsOnly: boolean,
): Comparison {
  const key = resultsOnly ? rowResult : rowKey;
  const pairs = rows.map((draft, i) => ({ draft, saved: savedRows[i] }));
  const differing = pairs.filter(({ draft, saved }) => key(draft) !== key(saved));
  const count = ({ draft, saved }: RowPair) =>
    step && !resultsOnly ? Math.max(callCount(draft), callCount(saved)) : 1;
  const sum = (list: readonly RowPair[]) => list.reduce((n, p) => n + count(p), 0);
  return { differing, changed: sum(differing), total: sum(pairs) };
}

function comparisonText(changed: number, total: number, unit: string, how: string): string {
  const counted = plural(total, unit) + how;
  return changed === 0 ? `None of the ${counted} differ` : `${changed} of ${counted} differ`;
}

export function comparisonSummary(
  comparisons: ReadonlyMap<string | null, Comparison | null>,
  caller: string | null,
  resultsOnly: boolean,
): string {
  const how = (c: string | null) => (c === null ? "" : ` through ${c}`);
  const unit = resultsOnly ? "result" : "input";
  const counted = [...comparisons.values()].filter((c) => c !== null);
  const chosen = comparisons.get(caller);
  if (comparisons.size === 1 && chosen != null) {
    const chosenUnit = caller === null && !resultsOnly ? "word" : unit;
    return `${comparisonText(chosen.changed, chosen.total, chosenUnit, how(caller))} from the saved pipelines.`;
  }
  const changed = counted.reduce((n, c) => n + c.changed, 0);
  const total = counted.reduce((n, c) => n + c.total, 0);
  const all = `${comparisonText(changed, total, unit, "")} from the saved pipelines`;
  if (chosen == null) return `${all}.`;
  const part = caller === null ? "directly" : `through ${caller}`;
  return `${all}, ${chosen.changed} of ${chosen.total} ${part}.`;
}

function rowKey(row: ResultRow): string {
  return JSON.stringify([row.subs.map((s) => [s.kind, s.kind === "notCalled" ? "" : phraseKey(s.run)]), row.end]);
}

function rowResult(row: ResultRow): string | null {
  if (row.end !== undefined) return row.end;
  const [sub] = row.subs;
  return sub.kind === "run" ? sub.run.end : null;
}

function callCount(row: ResultRow): number {
  return row.subs.filter((s) => s.kind === "run").length;
}

export function hasChanges(row: ResultRow): boolean {
  return row.subs.some(
    (s) => s.kind === "callerError" || (s.kind === "run" && (s.run.end === null || s.run.changes > 0)),
  );
}

export function subInput(sub: SubRow): string | null {
  return sub.kind === "run" ? sub.run.runs[0].word : null;
}

/** Saved and draft calls side by side when there are as many of each, otherwise the saved ones first. */
export function pairSubs(saved: ResultRow, draft: ResultRow): [SubRow | null, SubRow | null][] {
  if (saved.subs.length === draft.subs.length) return saved.subs.map((s, i) => [s, draft.subs[i]]);
  return [...saved.subs.map((s): [SubRow, null] => [s, null]), ...draft.subs.map((d): [null, SubRow] => [null, d])];
}
