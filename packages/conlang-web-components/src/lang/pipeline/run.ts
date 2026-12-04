import { splitSyllables } from "./checks";
import { Condition, ParsedPipeline, Position, Step } from "./parse";

export type Flags = {
  readonly [K in string]?: boolean;
};

export const MAX_STEPS = 10_000;
export const MAX_CALL_DEPTH = 1_000;

export interface StackFrame {
  readonly pipeline: string;
  readonly line: number;
}

export class PipelineRunError extends Error {
  readonly callStack: readonly StackFrame[];

  constructor(message: string, callStack: readonly StackFrame[]) {
    super(message);
    this.name = "PipelineRunError";
    this.callStack = callStack;
  }
}

export interface TraceStep {
  readonly pipeline: string;
  readonly line: number;
  readonly result: string;
  readonly calls?: readonly TraceStep[];
}

export interface Trace {
  readonly result: string;
  readonly steps: readonly TraceStep[];
}

/** One `@call` of a pipeline, whether or not it changed the string. */
export interface CallRecord {
  readonly input: string;
  readonly output: string;
  readonly steps: readonly TraceStep[];
}

export interface CallsRun {
  readonly result: string;
  readonly calls: readonly CallRecord[];
}

export interface Watch {
  readonly name: string;
  readonly calls: { input: string; output: string; steps: readonly TraceStep[] }[];
}

const stickyCopies = new WeakMap<RegExp, RegExp>();

function sticky(regex: RegExp): RegExp {
  let copy = stickyCopies.get(regex);
  if (copy === undefined) {
    copy = new RegExp(regex.source, regex.flags.replace("g", "") + "y");
    stickyCopies.set(regex, copy);
  }
  return copy;
}

function replaceAt(
  word: string,
  regex: RegExp,
  position: Position | null,
  replace: (word: string, regex: RegExp) => string,
): string {
  if (position === null) return replace(word, regex);
  const matches = [...word.matchAll(regex)];
  if (matches.length === 0) return word;
  const copy = sticky(regex);
  copy.lastIndex = (position === "first" ? matches[0] : matches[matches.length - 1]).index;
  return replace(word, copy);
}

function holds(condition: Condition, word: string, flags: Flags): boolean {
  switch (condition.kind) {
    case "if":
      return condition.regex.test(word);
    case "unless":
      return !condition.regex.test(word);
    case "flag":
      return (flags[condition.name] === true) !== condition.negated;
  }
}

export class PipelineRunner {
  readonly #pipelines: ReadonlyMap<string, ParsedPipeline>;
  readonly #flags: Flags;
  readonly #watch: Watch | null;
  #steps = 0;

  constructor(pipelines: ReadonlyMap<string, ParsedPipeline>, flags: Flags, watch: Watch | null = null) {
    this.#pipelines = pipelines;
    this.#flags = flags;
    this.#watch = watch;
  }

  public run(name: string, word: string, stack: readonly StackFrame[], trace: TraceStep[] | null): string {
    const pipeline = this.#pipelines.get(name);
    if (pipeline === undefined) throw new Error(`There's no pipeline called "${name}".`);
    for (const step of pipeline.steps) {
      if (++this.#steps > MAX_STEPS) {
        throw new PipelineRunError(`More than ${MAX_STEPS} steps ran.`, [
          ...stack,
          { pipeline: name, line: step.line },
        ]);
      }
      if (!step.conditions.every((c) => holds(c, word, this.#flags))) continue;
      const before = word;
      const calls: TraceStep[] | null = trace !== null && step.action.kind === "call" ? [] : null;
      word = this.#apply(name, step, word, stack, calls);
      if (trace !== null && word !== before) {
        const traced = { pipeline: name, line: step.line, result: word };
        trace.push(calls === null ? traced : { ...traced, calls });
      }
    }
    return word;
  }

  #apply(name: string, step: Step, word: string, stack: readonly StackFrame[], calls: TraceStep[] | null): string {
    const action = step.action;
    switch (action.kind) {
      case "rule":
        return replaceAt(word, action.regex, step.position, (w, r) => w.replace(r, action.to));
      case "table":
        return replaceAt(word, action.regex, step.position, (w, r) => w.replace(r, (m) => action.map.get(m) ?? m));
      case "unicode":
        return word.normalize(action.form);
      case "lowercase":
        return word.toLowerCase();
      case "syllabify": {
        if (action.check.except?.test(word)) return word;
        const syllables = splitSyllables(action.check, word);
        return syllables === null ? word : syllables.map((s) => s[0]).join(".");
      }
      case "call": {
        const inner = [...stack, { pipeline: name, line: step.line }];
        if (inner.length > MAX_CALL_DEPTH) {
          throw new PipelineRunError(`Calls are nested more than ${MAX_CALL_DEPTH} deep.`, inner);
        }
        if (this.#watch === null || action.name !== this.#watch.name) return this.run(action.name, word, inner, calls);
        const steps = calls ?? [];
        const record = { input: word, output: word, steps };
        this.#watch.calls.push(record);
        record.output = this.run(action.name, word, inner, steps);
        return record.output;
      }
    }
  }
}
