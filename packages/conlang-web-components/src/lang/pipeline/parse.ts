import { CheckLookup, LoadedCheck } from "./checks";
import { EMPTY, PipelineError } from "./config";
import {
  badEscape,
  GroupExpander,
  listToRegex,
  unescapeText,
  WHOLE_COLUMN_REFERENCE,
  WHOLE_GROUP_REFERENCE,
} from "./groups";

const FLAG_NAME = /^[A-Za-z0-9_]+$/;

export const DIRECTIVE = /^@(\S*)(?:\s+(.*))?$/;
const CONTEXT_FOCUS = /(?<=^| )_(?= |$)/g;

const UNICODE_FORMS = ["NFC", "NFD", "NFKC", "NFKD"] as const;
type UnicodeForm = (typeof UNICODE_FORMS)[number];

export type Position = "first" | "last";

export type Condition =
  | { readonly kind: "if" | "unless"; readonly regex: RegExp }
  | { readonly kind: "flag"; readonly name: string; readonly negated: boolean };

interface RuleAction {
  readonly kind: "rule";
  readonly from: string;
  readonly to: string;
  readonly left: string | null;
  readonly right: string | null;
  readonly regex: RegExp;
}

interface TableAction {
  readonly kind: "table";
  readonly from: string;
  readonly to: string;
  readonly left: string | null;
  readonly right: string | null;
  readonly regex: RegExp;
  readonly map: ReadonlyMap<string, string>;
}

interface CallAction {
  readonly kind: "call";
  readonly name: string;
}

interface UnicodeAction {
  readonly kind: "unicode";
  readonly form: UnicodeForm;
}

// TODO(rymiel): other more general string operations? (of which lowercase would be just one form)
interface LowercaseAction {
  readonly kind: "lowercase";
}

interface SyllabifyAction {
  readonly kind: "syllabify";
  readonly name: string;
  readonly check: LoadedCheck;
}

type Action = RuleAction | TableAction | CallAction | UnicodeAction | LowercaseAction | SyllabifyAction;

export interface Step {
  readonly line: number;
  readonly action: Action;
  readonly conditions: readonly Condition[];
  readonly position: Position | null;
}

type ModifierName = "first" | "last" | "if" | "unless" | "flag";

interface ParsedRule {
  readonly from: string;
  readonly to: string;
  readonly left: string | null;
  readonly right: string | null;
}

export interface ParsedPipeline {
  readonly source: readonly string[];
  readonly steps: readonly Step[];
}

interface RuleSplit {
  readonly rule?: ParsedRule;
  readonly error?: string;
}

export type Span = readonly [start: number, end: number];

/** Where the parts of a rule line are: the spans of its sides, untrimmed, and the positions of `->`, `/` and `_`. */
interface RuleLayout {
  readonly from: Span;
  readonly arrow: number;
  readonly to: Span;
  readonly context: { readonly slash: number; readonly span: Span; readonly focus: readonly number[] } | null;
}

/** Splits a rule line at its first spaced arrow and the first spaced slash after it, or `null` without an arrow. */
export function ruleLayout(text: string): RuleLayout | null {
  const arrow = text.indexOf(" -> ");
  if (arrow < 0) return null;
  const from: Span = [0, arrow];
  const slash = text.indexOf(" / ", arrow + 4);
  if (slash < 0) return { from, arrow: arrow + 1, to: [arrow + 4, text.length], context: null };
  const start = slash + 3;
  const focus = [...text.slice(start).matchAll(CONTEXT_FOCUS)].map((m) => start + m.index);
  return {
    from,
    arrow: arrow + 1,
    to: [arrow + 4, slash],
    context: { slash: slash + 1, span: [start, text.length], focus },
  };
}

function splitRule(text: string): RuleSplit {
  const layout = ruleLayout(text);
  if (layout === null) return { error: 'A rule needs " -> ", with a space on each side.' };
  const part = ([start, end]: Span) => text.slice(start, end).trim();
  let left: string | null = null;
  let right: string | null = null;
  if (layout.context !== null) {
    const { span, focus } = layout.context;
    if (focus.length === 0) return { error: 'The context needs a "_" with a space or the line\'s edge on each side.' };
    if (focus.length > 1) return { error: 'The context has more than one "_".' };
    left = part([span[0], focus[0]]) || null;
    right = part([focus[0] + 1, span[1]]) || null;
  }
  const from = part(layout.from);
  const to = part(layout.to);
  return { rule: { from: from === EMPTY ? "" : from, to: to === EMPTY ? "" : to, left, right } };
}

export const MODIFIERS: readonly string[] = ["first", "last", "if", "unless", "flag"] satisfies ModifierName[];
export const STEPS: readonly string[] = ["call", "unicode", "lowercase", "syllabify"] satisfies Exclude<
  Action["kind"],
  "rule" | "table"
>[];

interface PendingModifier {
  readonly line: number;
  readonly name: ModifierName;
  readonly condition: Condition | null;
}

export class PipelineParser {
  readonly #name: string;
  readonly #groups: GroupExpander;
  readonly #pipelines: ReadonlySet<string>;
  readonly #checks: CheckLookup;
  readonly #errors: PipelineError[] = [];
  readonly #steps: Step[] = [];
  #pending: PendingModifier[] = [];

  constructor(name: string, groups: GroupExpander, pipelines: ReadonlySet<string>, checks: CheckLookup) {
    this.#name = name;
    this.#groups = groups;
    this.#pipelines = pipelines;
    this.#checks = checks;
  }

  #error(line: number, message: string) {
    this.#errors.push({ pipeline: this.#name, line, message });
  }

  #compile(line: number, pattern: string, flags: string): RegExp | null {
    return this.#groups.regex(pattern, flags, (message) => this.#error(line, message));
  }

  /** `from` between the rule's contexts, as a global regex. */
  #compileRule(line: number, rule: ParsedRule, from: string): RegExp | null {
    const left = rule.left === null ? "" : `(?<=${rule.left})`;
    const right = rule.right === null ? "" : `(?=${rule.right})`;
    return this.#compile(line, `${left}${from}${right}`, "g");
  }

  #flushPending(reason: string) {
    for (const m of this.#pending)
      this.#error(m.line, `@${m.name} must be followed directly by a step, but ${reason}.`);
    this.#pending = [];
  }

  #addStep(line: number, action: Action | null) {
    const pending = this.#pending;
    this.#pending = [];
    const positions = pending.filter((m) => m.name === "first" || m.name === "last");
    let ok = action !== null;
    if (positions.length > 1) {
      this.#error(positions[1].line, "A step can have only one of @first and @last.");
      ok = false;
    }
    if (positions.length > 0 && action !== null && action.kind !== "rule" && action.kind !== "table") {
      this.#error(positions[0].line, `@${positions[0].name} applies only to rules and tables.`);
      ok = false;
    }
    if (pending.some((m) => m.condition === null && m.name !== "first" && m.name !== "last")) ok = false;
    if (!ok || action === null) return;
    const conditions = pending.flatMap((m) => (m.condition === null ? [] : [m.condition]));
    const position = positions.length === 0 ? null : (positions[0].name as Position);
    this.#steps.push({ line, action, conditions, position });
  }

  #parseModifier(line: number, name: ModifierName, value: string | null): Condition | null {
    if (name === "first" || name === "last") {
      if (value !== null) this.#error(line, `@${name} takes no value.`);
      return null;
    }
    if (value === null) {
      this.#error(line, `@${name} needs a value.`);
      return null;
    }
    if (name === "flag") {
      const negated = value.startsWith("!");
      const flag = negated ? value.slice(1) : value;
      if (!FLAG_NAME.test(flag)) {
        this.#error(line, `"${flag}" isn't a valid flag name. Use letters, digits and _.`);
        return null;
      }
      return { kind: "flag", name: flag, negated };
    }
    const regex = this.#compile(line, value, "");
    return regex === null ? null : { kind: name, regex };
  }

  #parseDirective(line: number, text: string) {
    const match = DIRECTIVE.exec(text)!;
    const name = match[1];
    const value = match[2] ?? null;
    if (MODIFIERS.includes(name)) {
      const modifier = name as ModifierName;
      const repeated = (modifier === "first" || modifier === "last") && this.#pending.some((m) => m.name === modifier);
      if (repeated) this.#error(line, `@${modifier} is repeated.`);
      this.#pending.push({ line, name: modifier, condition: this.#parseModifier(line, modifier, value) });
    } else if (name === "call") {
      const known = value !== null && this.#pipelines.has(value);
      if (value === null) this.#error(line, "@call needs a pipeline name.");
      else if (!known) this.#error(line, `There's no pipeline called "${value}".`);
      this.#addStep(line, known ? { kind: "call", name: value } : null);
    } else if (name === "unicode") {
      const form = UNICODE_FORMS.find((f) => f === value);
      if (form === undefined) this.#error(line, `@unicode needs one of ${UNICODE_FORMS.join(", ")}.`);
      this.#addStep(line, form === undefined ? null : { kind: "unicode", form });
    } else if (name === "lowercase") {
      this.#addStep(line, { kind: "lowercase" });
    } else if (name === "syllabify") {
      const check = value === null ? undefined : this.#checks.loaded.get(value);
      if (value === null) this.#error(line, "@syllabify needs a check name.");
      else if (!this.#checks.names.has(value)) this.#error(line, `There's no check called "${value}".`);
      else if (check !== undefined && check.kind !== "syllable")
        this.#error(line, `"${value}" isn't a syllable check.`);
      const ok = value !== null && check !== undefined && check.kind === "syllable";
      this.#addStep(line, ok ? { kind: "syllabify", name: value, check } : null);
    } else {
      this.#error(line, name === "" ? "A directive needs a name after @." : `Unknown directive @${name}.`);
      this.#addStep(line, null);
    }
  }

  #parseTable(line: number, rule: ParsedRule, fromRef: RegExpExecArray, toRef: RegExpExecArray): TableAction | null {
    const from = this.#groups.column(fromRef[1], fromRef[2]);
    const to = this.#groups.column(toRef[1], toRef[2]);
    if ("error" in from || "error" in to) {
      for (const found of [from, to]) {
        if ("error" in found && !found.error.nested) this.#error(line, found.error.message);
      }
      return null;
    }
    if (fromRef[1] !== toRef[1]) {
      this.#error(line, `A table rule needs two columns of one table, but ${rule.from} and ${rule.to} aren't.`);
      return null;
    }
    if (fromRef[2] === toRef[2]) {
      this.#error(line, `A table rule needs two different columns, but both sides are ${rule.from}.`);
      return null;
    }
    let ok = true;
    const duplicates = [...new Set(from.items.filter((item, i) => from.items.indexOf(item) !== i))];
    for (const item of duplicates) {
      const shown = item === "" ? EMPTY : item;
      this.#error(line, `The column ${rule.from} has "${shown}" more than once, so it can't be the "from" side.`);
      ok = false;
    }
    const regex = this.#compileRule(line, rule, listToRegex(from.items));
    if (!ok || regex === null) return null;
    const map = new Map(from.items.map((item, i) => [item, to.items[i]]));
    return { kind: "table", ...rule, regex, map };
  }

  #parseRule(line: number, text: string) {
    const { rule, error } = splitRule(text);
    if (rule === undefined) {
      this.#error(line, error!);
      this.#addStep(line, null);
      return;
    }
    const fromColumn = WHOLE_COLUMN_REFERENCE.exec(rule.from);
    const toColumn = WHOLE_COLUMN_REFERENCE.exec(rule.to);
    if (fromColumn !== null && toColumn !== null) {
      this.#addStep(line, this.#parseTable(line, rule, fromColumn, toColumn));
      return;
    }
    const toGroup = WHOLE_GROUP_REFERENCE.exec(rule.to)?.[1];
    let message: string | null = null;
    if (toGroup !== undefined && this.#groups.get(toGroup) !== undefined) {
      message = `Groups aren't expanded in "to".`;
    } else if (toColumn !== null && this.#groups.hasTable(toColumn[1])) {
      message = `Columns aren't expanded in "to", except in a table rule, {table.a} -> {table.b}.`;
    }
    const to = unescapeText(rule.to);
    if (message !== null || to === null) {
      this.#error(line, message ?? badEscape(rule.to));
      this.#addStep(line, null);
      return;
    }
    const regex = this.#compileRule(line, rule, rule.from);
    this.#addStep(line, regex === null ? null : { kind: "rule", ...rule, to, regex });
  }

  public parse(source: string): { parsed: ParsedPipeline; errors: readonly PipelineError[] } {
    const lines = source.split("\n");
    lines.forEach((raw, i) => {
      const line = i + 1;
      const text = raw.trim();
      if (text === "") {
        this.#flushPending("a blank line comes first");
      } else if (text.startsWith("#")) {
        this.#flushPending("a comment comes first");
      } else if (text.startsWith("@")) {
        this.#parseDirective(line, text);
      } else {
        this.#parseRule(line, text);
      }
    });
    this.#flushPending("the pipeline ends first");
    return { parsed: { source: lines, steps: this.#steps }, errors: this.#errors };
  }
}
