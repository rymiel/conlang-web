import { CheckFailure, CheckLookup, loadCheck, LoadedCheck, splitSyllables } from "./checks";
import { FLAG_NAME, isObject, isStringList, PIPELINE_NAME, PipelineError, PipelinesConfig } from "./config";
import { GroupExpander, LoadedTable, loadGroups, loadTables } from "./groups";
import { ParsedPipeline, PipelineParser } from "./parse";
import { CallsRun, Flags, PipelineRunner, Trace, TraceStep, Watch } from "./run";

export type WordTransform = (word: string, flags?: Flags) => string;

type SyllableParts = Readonly<Record<string, string>>;

function loadFlags(raw: unknown, errors: PipelineError[]): Map<string, Flags> {
  const flags = new Map<string, Flags>();
  if (raw === undefined) return flags;
  if (!isObject(raw)) {
    errors.push({ part: "", message: '"flags" must be an object.' });
    return flags;
  }
  for (const [part, names] of Object.entries(raw)) {
    if (!isStringList(names)) {
      errors.push({ part, message: "A part's flags must be a list of names." });
      continue;
    }
    const invalid = names.filter((name) => !FLAG_NAME.test(name));
    for (const name of invalid) {
      errors.push({ part, message: `"${name}" isn't a valid flag name. Use letters, digits and _.` });
    }
    if (invalid.length === 0) flags.set(part, Object.fromEntries(names.map((name) => [name, true])));
  }
  return flags;
}

export class PipelineSet {
  readonly #pipelines = new Map<string, ParsedPipeline>();
  readonly #checks = new Map<string, LoadedCheck>();
  readonly #groups: GroupExpander;
  readonly #tables: ReadonlyMap<string, LoadedTable | null>;
  readonly #flags: ReadonlyMap<string, Flags>;
  readonly errors: readonly PipelineError[];

  constructor(config: PipelinesConfig) {
    const errors: PipelineError[] = [];
    const tables = loadTables(config.tables, errors);
    this.#tables = tables;
    const groups = loadGroups(config.groups, tables, errors);
    this.#groups = groups;
    const sources = typeof config.pipelines === "object" && config.pipelines !== null ? config.pipelines : {};
    const names = new Set(Object.keys(sources));
    const checkErrors: PipelineError[] = [];
    const checks = config.checks ?? {};
    const checksValid = isObject(checks);
    if (checksValid) {
      for (const [name, raw] of Object.entries(checks)) {
        const check = loadCheck(name, raw, groups, names, checkErrors);
        if (check !== null) this.#checks.set(name, check);
      }
    }
    const lookup: CheckLookup = { names: new Set(checksValid ? Object.keys(checks) : []), loaded: this.#checks };
    for (const [name, source] of Object.entries(sources)) {
      if (!PIPELINE_NAME.test(name)) {
        errors.push({ pipeline: name, message: `"${name}" isn't a valid pipeline name. Use letters, digits and _.` });
      }
      if (typeof source !== "string") {
        errors.push({ pipeline: name, message: "A pipeline's source must be a string." });
        continue;
      }
      const result = new PipelineParser(name, groups, names, lookup).parse(source);
      this.#pipelines.set(name, result.parsed);
      errors.push(...result.errors);
    }
    if (!checksValid) errors.push({ message: '"checks" must be an object.' });
    errors.push(...checkErrors);
    this.#flags = loadFlags(config.flags, errors);
    this.errors = errors;
  }

  public groupRegex(name: string): RegExp | null {
    if (this.#groups.get(name) === undefined) return null;
    return this.#groups.regex(`{${name}}`, "", () => undefined);
  }

  /** A table, or `null` if there's none by that name or it has errors. */
  public table(name: string): LoadedTable | null {
    return this.#tables.get(name) ?? null;
  }

  public get checks(): ReadonlyMap<string, LoadedCheck> {
    return this.#checks;
  }

  public check(word: string, flags: Flags = {}): CheckFailure[] {
    if (this.errors.length > 0) throw new Error("The checks can't run while the pipelines have errors.");
    const inputs = new Map<string, string | Error>();
    const failures: CheckFailure[] = [];
    for (const [name, check] of this.#checks) {
      let text: string | Error = word;
      if (check.input !== null) {
        if (!inputs.has(check.input)) {
          try {
            inputs.set(check.input, this.run(check.input, word, flags));
          } catch (err) {
            inputs.set(check.input, err instanceof Error ? err : new Error(String(err)));
          }
        }
        text = inputs.get(check.input)!;
      }
      if (text instanceof Error) {
        failures.push({ check: name, message: `error in ${check.input}: ${text.message}` });
      } else if (check.except?.test(text)) {
        continue;
      } else if (check.regex.test(text) !== (check.kind !== "forbid")) {
        failures.push({ check: name, message: check.message });
      }
    }
    return failures;
  }

  public syllables(name: string, word: string, flags: Flags = {}): SyllableParts[] {
    if (this.errors.length > 0) throw new Error("The checks can't run while the pipelines have errors.");
    const check = this.#checks.get(name);
    if (check === undefined) throw new Error(`There's no check called "${name}".`);
    if (check.kind !== "syllable") throw new Error(`"${name}" isn't a syllable check.`);
    const text = check.input === null ? word : this.run(check.input, word, flags);
    if (check.except?.test(text)) return [];
    const syllables = splitSyllables(check, text) ?? [];
    return syllables.map((s) => Object.fromEntries(check.parts.map((part) => [part, s.groups?.[part] ?? ""])));
  }

  public has(name: string): boolean {
    return this.#pipelines.has(name);
  }

  /** The pipelines, in config order. */
  public get names(): readonly string[] {
    return [...this.#pipelines.keys()];
  }

  public get(name: string): ParsedPipeline | undefined {
    return this.#pipelines.get(name);
  }

  /** The flags that `name` and the pipelines it calls read. */
  public flags(name: string): readonly string[] {
    const names = new Set<string>();
    for (const pipeline of [name, ...this.reach(name)]) {
      for (const step of this.#pipelines.get(pipeline)?.steps ?? []) {
        for (const condition of step.conditions) if (condition.kind === "flag") names.add(condition.name);
      }
    }
    return [...names].sort();
  }

  /** The flags a word of `part` runs with. */
  public partFlags(part: string): Flags {
    return this.#flags.get(part) ?? {};
  }

  /** Every flag any pipeline reads, sorted, with the pipelines that read it themselves, in config order. */
  public flagReaders(): ReadonlyMap<string, readonly string[]> {
    const readers = new Map<string, string[]>();
    for (const [name, pipeline] of this.#pipelines) {
      for (const step of pipeline.steps) {
        for (const condition of step.conditions) {
          if (condition.kind !== "flag") continue;
          const list = readers.get(condition.name) ?? [];
          if (!list.includes(name)) list.push(name);
          readers.set(condition.name, list);
        }
      }
    }
    return new Map([...readers].sort(([a], [b]) => (a < b ? -1 : 1)));
  }

  /** The pipelines `name` runs through `@call`, directly or not. */
  public reach(name: string): ReadonlySet<string> {
    const reached = new Set<string>();
    const pending = [name];
    while (pending.length > 0) {
      for (const step of this.#pipelines.get(pending.pop()!)?.steps ?? []) {
        if (step.action.kind !== "call" || reached.has(step.action.name)) continue;
        reached.add(step.action.name);
        pending.push(step.action.name);
      }
    }
    return reached;
  }

  #runner(flags: Flags, watch: Watch | null = null): PipelineRunner {
    if (this.errors.length > 0) throw new Error("The pipelines can't run while they have errors.");
    return new PipelineRunner(this.#pipelines, flags, watch);
  }

  public run(name: string, word: string, flags: Flags = {}): string {
    return this.#runner(flags).run(name, word, [], null);
  }

  public trace(name: string, word: string, flags: Flags = {}): Trace {
    const steps: TraceStep[] = [];
    const result = this.#runner(flags).run(name, word, [], steps);
    return { result, steps };
  }

  /** Runs `name`, recording every `@call` of `step` at any depth, in the order they start. */
  public calls(name: string, step: string, word: string, flags: Flags = {}): CallsRun {
    const watch: Watch = { name: step, calls: [] };
    const result = this.#runner(flags, watch).run(name, word, [], null);
    return { result, calls: watch.calls };
  }

  public transform(name: string): WordTransform {
    if (this.errors.length > 0 || !this.has(name)) return (word) => word;
    return (word, flags = {}) => {
      try {
        return this.run(name, word, flags);
      } catch (err) {
        console.error(`Pipeline "${name}" failed on "${word}"`, err);
        return word;
      }
    };
  }
}
