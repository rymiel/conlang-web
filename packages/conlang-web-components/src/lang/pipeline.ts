import { plural } from "../util";

export type Flags = {
  readonly [K in string]?: boolean;
};

export type PipelineGroup = string | readonly string[];

export type WordTransform = (word: string, flags?: Flags) => string;

export interface PipelineCheck {
  readonly input?: string;
  readonly require?: string;
  readonly forbid?: string;
  readonly syllable?: string;
  readonly except?: string;
  readonly message: string;
}

export type SyllableParts = Readonly<Record<string, string>>;

export interface PipelineTable {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface PipelinesConfig {
  readonly groups: { readonly [name: string]: PipelineGroup };
  readonly tables?: { readonly [name: string]: PipelineTable };
  readonly pipelines: { readonly [name: string]: string };
  readonly checks?: { readonly [name: string]: PipelineCheck };
}

export const DEFAULT_PIPELINES: PipelinesConfig = { groups: {}, tables: {}, pipelines: {}, checks: {} };

export const PIPELINE_NAME = /^[A-Za-z0-9_]+$/;
export const GROUP_NAME = /^[A-Za-z_]+$/;
export const FLAG_NAME = /^[A-Za-z0-9_]+$/;
export const GROUP_REFERENCE = /^\{([A-Za-z_]+)\}/;
export const WHOLE_GROUP_REFERENCE = /^\{([A-Za-z_]+)\}$/;
export const COLUMN_REFERENCE = /^\{([A-Za-z_]+)\.([A-Za-z_]+)\}/;
export const WHOLE_COLUMN_REFERENCE = /^\{([A-Za-z_]+)\.([A-Za-z_]+)\}$/;
const ESCAPE = /\\u([0-9A-Fa-f]{4})/g;
const BAD_ESCAPE = /\\u(?![0-9A-Fa-f]{4})/;
const MAX_DEPTH = 20;
export const MAX_STEPS = 10_000;
export const MAX_CALL_DEPTH = 1_000;
export const EMPTY = "∅";
export const DIRECTIVE = /^@(\S*)(?:\s+(.*))?$/;
export const CONTEXT_FOCUS = /(?<=^| )_(?= |$)/g;

export const UNICODE_FORMS = ["NFC", "NFD", "NFKC", "NFKD"] as const;
export type UnicodeForm = (typeof UNICODE_FORMS)[number];

export interface PipelineError {
  readonly pipeline?: string;
  readonly group?: string;
  readonly table?: string;
  readonly check?: string;
  readonly line?: number;
  readonly message: string;
}

export type Position = "first" | "last";

export type Condition =
  | { readonly kind: "if" | "unless"; readonly regex: RegExp }
  | { readonly kind: "flag"; readonly name: string; readonly negated: boolean };

export interface RuleAction {
  readonly kind: "rule";
  readonly from: string;
  readonly to: string;
  readonly left: string | null;
  readonly right: string | null;
  readonly regex: RegExp;
}

export interface TableAction {
  readonly kind: "table";
  readonly from: string;
  readonly to: string;
  readonly left: string | null;
  readonly right: string | null;
  readonly regex: RegExp;
  readonly map: ReadonlyMap<string, string>;
}

export interface CallAction {
  readonly kind: "call";
  readonly name: string;
}

export interface UnicodeAction {
  readonly kind: "unicode";
  readonly form: UnicodeForm;
}

// TODO(rymiel): other more general string operations? (of which lowercase would be just one form)
export interface LowercaseAction {
  readonly kind: "lowercase";
}

export interface SyllabifyAction {
  readonly kind: "syllabify";
  readonly name: string;
  readonly check: LoadedCheck;
}

export type Action = RuleAction | TableAction | CallAction | UnicodeAction | LowercaseAction | SyllabifyAction;

export interface Step {
  readonly line: number;
  readonly action: Action;
  readonly conditions: readonly Condition[];
  readonly position: Position | null;
}

export type ModifierName = "first" | "last" | "if" | "unless" | "flag";

export interface ParsedRule {
  readonly from: string;
  readonly to: string;
  readonly left: string | null;
  readonly right: string | null;
}

export type PipelineLine = { readonly line: number } & (
  | { readonly kind: "blank" }
  | { readonly kind: "comment"; readonly text: string }
  | { readonly kind: "modifier"; readonly name: ModifierName; readonly value: string | null }
  | { readonly kind: "rule"; readonly rule: ParsedRule; readonly table: boolean }
  | { readonly kind: "call"; readonly name: string }
  | { readonly kind: "unicode"; readonly form: string }
  | { readonly kind: "lowercase" }
  | { readonly kind: "syllabify"; readonly check: string }
  | { readonly kind: "invalid"; readonly text: string }
);

export interface ParsedPipeline {
  readonly source: readonly string[];
  readonly lines: readonly PipelineLine[];
  readonly steps: readonly Step[];
}

interface ExpansionError {
  readonly message: string;
  readonly nested: boolean;
  readonly contextual: boolean;
}

interface Expansion {
  readonly out: string;
  readonly inClass: boolean;
  readonly errors: readonly ExpansionError[];
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

export function listToRegex(items: readonly string[]): string {
  const sorted = [...new Set(items)].sort((a, b) => b.length - a.length);
  return `(?:${sorted.map(escapeRegex).join("|")})`;
}

export function unescapeText(text: string): string | null {
  if (BAD_ESCAPE.test(text)) return null;
  return text.replace(ESCAPE, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

function badEscape(text: string): string {
  return `In "${text}", "\\u" must be followed by four hex digits.`;
}

export type LoadedTable = ReadonlyMap<string, readonly string[]>;

type ColumnLookup = { readonly items: readonly string[] } | { readonly error: ExpansionError };

class GroupExpander {
  readonly #groups: ReadonlyMap<string, PipelineGroup>;
  readonly #tables: ReadonlyMap<string, LoadedTable | null>;
  readonly #broken = new Set<string>();

  constructor(groups: ReadonlyMap<string, PipelineGroup>, tables: ReadonlyMap<string, LoadedTable | null>) {
    this.#groups = groups;
    this.#tables = tables;
  }

  public markBroken(name: string) {
    this.#broken.add(name);
  }

  public get(name: string): PipelineGroup | undefined {
    return this.#groups.get(name);
  }

  public hasTable(name: string): boolean {
    return this.#tables.has(name);
  }

  public column(table: string, column: string): ColumnLookup {
    const loaded = this.#tables.get(table);
    if (loaded === undefined) {
      return { error: { message: `There's no table called "${table}".`, nested: false, contextual: false } };
    }
    if (loaded === null)
      return { error: { message: `The table "${table}" has errors.`, nested: true, contextual: false } };
    const items = loaded.get(column);
    if (items === undefined) {
      return {
        error: { message: `The table "${table}" has no column "${column}".`, nested: false, contextual: false },
      };
    }
    return { items };
  }

  public expand(text: string, inClass = false, depth = 0, stack: readonly string[] = []): Expansion {
    if (depth > MAX_DEPTH) {
      return {
        out: "",
        inClass,
        errors: [{ message: `Groups are nested more than ${MAX_DEPTH} deep.`, nested: false, contextual: true }],
      };
    }
    const errors: ExpansionError[] = [];
    let out = "";
    let i = 0;
    while (i < text.length) {
      const c = text[i];
      if (c === "\\") {
        out += text.slice(i, i + 2);
        i += 2;
        continue;
      }
      const columnReference = c === "{" ? COLUMN_REFERENCE.exec(text.slice(i)) : null;
      if (columnReference !== null) {
        const [ref, table, column] = columnReference;
        const found = this.column(table, column);
        if ("error" in found) {
          errors.push(found.error);
        } else if (inClass) {
          errors.push({ message: `The column ${ref} can't be used inside […].`, nested: false, contextual: true });
        } else if (found.items.includes("")) {
          errors.push({
            message: `The column ${ref} has an empty cell, so it can only be used in a table rule.`,
            nested: false,
            contextual: true,
          });
        } else {
          out += listToRegex(found.items);
        }
        i += ref.length;
        continue;
      }
      const reference = c === "{" ? GROUP_REFERENCE.exec(text.slice(i)) : null;
      if (reference !== null) {
        const name = reference[1];
        const group = this.#groups.get(name);
        if (group === undefined) {
          errors.push({ message: `Unknown group {${name}}.`, nested: false, contextual: false });
        } else if (this.#broken.has(name)) {
          errors.push({ message: `{${name}} has errors.`, nested: true, contextual: false });
        } else if (stack.includes(name)) {
          errors.push({ message: `{${name}} refers to itself.`, nested: false, contextual: true });
        } else if (typeof group === "string") {
          const inner = this.expand(group, inClass, depth + 1, [...stack, name]);
          out += inner.out;
          inClass = inner.inClass;
          errors.push(...inner.errors.map((e) => (e.contextual ? e : { ...e, nested: true })));
        } else if (inClass) {
          errors.push({
            message: `The list group {${name}} can't be used inside […].`,
            nested: false,
            contextual: true,
          });
        } else {
          out += listToRegex(group);
        }
        i += reference[0].length;
        continue;
      }
      if (c === "[" && !inClass) inClass = true;
      else if (c === "]" && inClass) inClass = false;
      out += c;
      i++;
    }
    return { out, inClass, errors };
  }
}

interface RuleSplit {
  readonly rule?: ParsedRule;
  readonly error?: string;
}

function splitRule(text: string): RuleSplit {
  const arrow = text.indexOf(" -> ");
  if (arrow < 0) return { error: 'A rule needs " -> ", with a space on each side.' };
  const from = text.slice(0, arrow).trim();
  let to = text.slice(arrow + 4);
  let left: string | null = null;
  let right: string | null = null;
  const slash = to.indexOf(" / ");
  if (slash >= 0) {
    const context = to.slice(slash + 3);
    to = to.slice(0, slash);
    const underscores = [...context.matchAll(CONTEXT_FOCUS)];
    if (underscores.length === 0)
      return { error: 'The context needs a "_" with a space or the line\'s edge on each side.' };
    if (underscores.length > 1) return { error: 'The context has more than one "_".' };
    const index = underscores[0].index;
    left = context.slice(0, index).trim() || null;
    right = context.slice(index + 1).trim() || null;
  }
  to = to.trim();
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

class PipelineParser {
  readonly #name: string;
  readonly #groups: GroupExpander;
  readonly #pipelines: ReadonlySet<string>;
  readonly #checks: CheckLookup;
  readonly #errors: PipelineError[] = [];
  readonly #lines: PipelineLine[] = [];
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

  #expand(line: number, text: string): string | null {
    const result = this.#groups.expand(text);
    const reported = result.errors.filter((e) => !e.nested);
    for (const e of reported) this.#error(line, e.message);
    return result.errors.length === 0 ? result.out : null;
  }

  #compile(line: number, pattern: string, flags: string): RegExp | null {
    const expanded = this.#expand(line, pattern);
    if (expanded === null) return null;
    try {
      return new RegExp(expanded, flags);
    } catch (err) {
      this.#error(line, err instanceof Error ? err.message : String(err));
      return null;
    }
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
      this.#lines.push({ kind: "modifier", line, name: modifier, value });
      const repeated = (modifier === "first" || modifier === "last") && this.#pending.some((m) => m.name === modifier);
      if (repeated) this.#error(line, `@${modifier} is repeated.`);
      this.#pending.push({ line, name: modifier, condition: this.#parseModifier(line, modifier, value) });
    } else if (name === "call") {
      if (value === null) {
        this.#lines.push({ kind: "invalid", line, text });
        this.#error(line, "@call needs a pipeline name.");
        this.#addStep(line, null);
      } else {
        this.#lines.push({ kind: "call", line, name: value });
        const known = this.#pipelines.has(value);
        if (!known) this.#error(line, `There's no pipeline called "${value}".`);
        this.#addStep(line, known ? { kind: "call", name: value } : null);
      }
    } else if (name === "unicode") {
      this.#lines.push({ kind: "unicode", line, form: value ?? "" });
      const form = UNICODE_FORMS.find((f) => f === value);
      if (form === undefined) this.#error(line, `@unicode needs one of ${UNICODE_FORMS.join(", ")}.`);
      this.#addStep(line, form === undefined ? null : { kind: "unicode", form });
    } else if (name === "lowercase") {
      this.#lines.push({ kind: "lowercase", line });
      this.#addStep(line, { kind: "lowercase" });
    } else if (name === "syllabify") {
      if (value === null) {
        this.#lines.push({ kind: "invalid", line, text });
        this.#error(line, "@syllabify needs a check name.");
        this.#addStep(line, null);
        return;
      }
      this.#lines.push({ kind: "syllabify", line, check: value });
      const check = this.#checks.loaded.get(value);
      if (!this.#checks.names.has(value)) this.#error(line, `There's no check called "${value}".`);
      else if (check !== undefined && check.kind !== "syllable")
        this.#error(line, `"${value}" isn't a syllable check.`);
      const ok = check !== undefined && check.kind === "syllable";
      this.#addStep(line, ok ? { kind: "syllabify", name: value, check } : null);
    } else {
      this.#lines.push({ kind: "invalid", line, text });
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
    const pattern = `${rule.left === null ? "" : `(?<=${rule.left})`}${listToRegex(from.items)}${rule.right === null ? "" : `(?=${rule.right})`}`;
    const regex = this.#compile(line, pattern, "g");
    if (!ok || regex === null) return null;
    const map = new Map(from.items.map((item, i) => [item, to.items[i]]));
    return { kind: "table", ...rule, regex, map };
  }

  #parseRule(line: number, text: string) {
    const { rule, error } = splitRule(text);
    if (rule === undefined) {
      this.#lines.push({ kind: "invalid", line, text });
      this.#error(line, error!);
      this.#addStep(line, null);
      return;
    }
    const fromColumn = WHOLE_COLUMN_REFERENCE.exec(rule.from);
    const toColumn = WHOLE_COLUMN_REFERENCE.exec(rule.to);
    if (fromColumn !== null && toColumn !== null) {
      this.#lines.push({ kind: "rule", line, rule, table: true });
      this.#addStep(line, this.#parseTable(line, rule, fromColumn, toColumn));
      return;
    }
    this.#lines.push({ kind: "rule", line, rule, table: false });
    const fromRef = WHOLE_GROUP_REFERENCE.exec(rule.from)?.[1];
    const toRef = WHOLE_GROUP_REFERENCE.exec(rule.to)?.[1];
    const fromGroup = fromRef === undefined ? undefined : this.#groups.get(fromRef);
    const toGroup = toRef === undefined ? undefined : this.#groups.get(toRef);
    let message: string | null = null;
    if (Array.isArray(fromGroup) && Array.isArray(toGroup)) {
      message = `Tables are no longer made from list groups. Make a table, and write {table.a} -> {table.b}.`;
    } else if (toGroup !== undefined) {
      message = `Groups aren't expanded in "to".`;
    } else if (toColumn !== null && this.#groups.hasTable(toColumn[1])) {
      message = `Columns aren't expanded in "to", except in a table rule, {table.a} -> {table.b}.`;
    }
    const to = unescapeText(rule.to);
    if (message === null && to === null) message = badEscape(rule.to);
    if (message !== null || to === null) {
      this.#error(line, message!);
      this.#addStep(line, null);
      return;
    }
    const pattern = `${rule.left === null ? "" : `(?<=${rule.left})`}${rule.from}${rule.right === null ? "" : `(?=${rule.right})`}`;
    const regex = this.#compile(line, pattern, "g");
    this.#addStep(line, regex === null ? null : { kind: "rule", ...rule, to, regex });
  }

  public parse(source: string): { parsed: ParsedPipeline; errors: readonly PipelineError[] } {
    const lines = source.split("\n");
    lines.forEach((raw, i) => {
      const line = i + 1;
      const text = raw.trim();
      if (text === "") {
        this.#lines.push({ kind: "blank", line });
        this.#flushPending("a blank line comes first");
      } else if (text.startsWith("#")) {
        this.#lines.push({ kind: "comment", line, text: text.slice(1).trim() });
        this.#flushPending("a comment comes first");
      } else if (text.startsWith("@")) {
        this.#parseDirective(line, text);
      } else {
        this.#parseRule(line, text);
      }
    });
    this.#flushPending("the pipeline ends first");
    return { parsed: { source: lines, lines: this.#lines, steps: this.#steps }, errors: this.#errors };
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((i) => typeof i === "string");
}

const TABLE_FIELDS: readonly string[] = ["columns", "rows"];

function loadTable(name: string, raw: unknown, errors: PipelineError[]): LoadedTable | null {
  const error = (message: string) => errors.push({ table: name, message });
  const before = errors.length;
  if (!GROUP_NAME.test(name)) error(`"${name}" isn't a valid table name. Use letters and _.`);
  if (!isObject(raw)) {
    error("A table must be an object.");
    return null;
  }
  for (const field of Object.keys(raw).filter((f) => !TABLE_FIELDS.includes(f))) error(`Unknown field "${field}".`);
  const { columns, rows } = raw;
  if (!isStringList(columns)) error('"columns" must be a list of names.');
  if (!Array.isArray(rows) || !rows.every(isStringList))
    error('"rows" must be a list of rows, each a list of strings.');
  if (!isStringList(columns) || !Array.isArray(rows) || !rows.every(isStringList)) return null;
  if (columns.length === 0) error("The table has no columns.");
  if (rows.length === 0) error("The table has no rows.");
  for (const column of columns) {
    if (!GROUP_NAME.test(column)) error(`"${column}" isn't a valid column name. Use letters and _.`);
  }
  for (const column of new Set(columns.filter((c, i) => columns.indexOf(c) !== i))) {
    error(`There's more than one column called "${column}".`);
  }
  const cells = rows.map((row, i) => {
    if (row.length !== columns.length) {
      error(`Row ${i + 1} has ${plural(row.length, "cell")}, but there are ${plural(columns.length, "column")}.`);
    }
    return row.map((cell) => {
      const text = unescapeText(cell);
      if (text === null) error(`Row ${i + 1}: ${badEscape(cell)}`);
      return text ?? cell;
    });
  });
  if (errors.length > before) return null;
  return new Map(columns.map((column, i) => [column, cells.map((row) => row[i])]));
}

function loadTables(raw: unknown, errors: PipelineError[]): Map<string, LoadedTable | null> {
  const tables = new Map<string, LoadedTable | null>();
  if (raw === undefined) return tables;
  if (!isObject(raw)) {
    errors.push({ message: '"tables" must be an object.' });
    return tables;
  }
  for (const [name, value] of Object.entries(raw)) tables.set(name, loadTable(name, value, errors));
  return tables;
}

function loadGroups(raw: unknown, tables: ReadonlyMap<string, LoadedTable | null>, errors: PipelineError[]) {
  const groups = new Map<string, PipelineGroup>();
  const entries = typeof raw === "object" && raw !== null ? Object.entries(raw) : [];
  if (!isObject(raw)) {
    errors.push({ message: '"groups" must be an object.' });
  }
  const broken = new Set<string>();
  for (const [name, value] of entries) {
    const before = errors.length;
    if (!GROUP_NAME.test(name)) {
      errors.push({ group: name, message: `"${name}" isn't a valid group name. Use letters and _.` });
    }
    if (typeof value === "string") {
      groups.set(name, value);
    } else if (isStringList(value)) {
      if (value.length === 0) errors.push({ group: name, message: "The list has no items." });
      if (value.includes("")) errors.push({ group: name, message: `The list has an empty item, ${EMPTY}.` });
      const items = value.map((item) => {
        const text = unescapeText(item);
        if (text === null) errors.push({ group: name, message: badEscape(item) });
        return text ?? item;
      });
      const duplicates = [...new Set(items.filter((item, i) => item !== "" && items.indexOf(item) !== i))];
      for (const item of duplicates) {
        errors.push({ group: name, message: `"${item}" is in the list more than once.` });
      }
      groups.set(name, items);
    } else {
      errors.push({ group: name, message: "A group must be a string or a list of strings." });
    }
    if (errors.length > before) broken.add(name);
  }
  const expander = new GroupExpander(groups, tables);
  for (const [name, value] of groups) {
    if (typeof value !== "string") continue;
    const { errors: found } = expander.expand(value, false, 0, [name]);
    for (const e of found.filter((e) => !e.nested)) errors.push({ group: name, message: e.message });
    if (found.length > 0) broken.add(name);
  }
  for (const name of broken) expander.markBroken(name);
  return expander;
}

const CHECK_FIELDS: readonly string[] = ["input", "require", "forbid", "syllable", "except", "message"];
export const CHECK_KINDS = ["require", "forbid", "syllable"] as const;
export type CheckKind = (typeof CHECK_KINDS)[number];

export interface LoadedCheck {
  readonly input: string | null;
  readonly kind: CheckKind;
  readonly regex: RegExp;
  readonly except: RegExp | null;
  readonly splitter: RegExp | null;
  readonly parts: readonly string[];
  readonly message: string;
}

export interface CheckFailure {
  readonly check: string;
  readonly message: string;
}

interface CheckLookup {
  readonly names: ReadonlySet<string>;
  readonly loaded: ReadonlyMap<string, LoadedCheck>;
}

interface RenamedParts {
  readonly copy: string;
  readonly parts: readonly string[];
  readonly errors: readonly string[];
}

const NAMED_GROUP = /^\(\?<([^=!>][^>]*)>/;
const NAMED_BACKREFERENCE = /^\\k<([^>]*)>/;

function renameParts(regex: string): RenamedParts {
  const parts: string[] = [];
  const errors: string[] = [];
  let numbered = false;
  let inClass = false;
  let copy = "";
  let i = 0;
  while (i < regex.length) {
    const c = regex[i];
    if (c === "\\") {
      const reference = inClass ? null : NAMED_BACKREFERENCE.exec(regex.slice(i));
      if (reference !== null) {
        copy += `\\k<${reference[1]}$>`;
        i += reference[0].length;
        continue;
      }
      if (!inClass && /[1-9]/.test(regex[i + 1] ?? "")) numbered = true;
      copy += regex.slice(i, i + 2);
      i += 2;
      continue;
    }
    const group = c === "(" && !inClass ? NAMED_GROUP.exec(regex.slice(i)) : null;
    if (group !== null) {
      const name = group[1];
      if (name.includes("$")) errors.push(`The part name "${name}" can't contain $.`);
      parts.push(name);
      copy += `(?<${name}$>`;
      i += group[0].length;
      continue;
    }
    if (c === "[" && !inClass) inClass = true;
    else if (c === "]" && inClass) inClass = false;
    copy += c;
    i++;
  }
  if (numbered) errors.push("A syllable regex can't use numbered backreferences. Name the group, and use \\k<name>.");
  return { copy, parts, errors };
}

function loadCheck(
  name: string,
  raw: unknown,
  groups: GroupExpander,
  pipelines: ReadonlySet<string>,
  errors: PipelineError[],
): LoadedCheck | null {
  const error = (message: string) => errors.push({ check: name, message });
  const expand = (pattern: string): string | null => {
    const expanded = groups.expand(pattern);
    for (const e of expanded.errors.filter((e) => !e.nested)) error(e.message);
    return expanded.errors.length === 0 ? expanded.out : null;
  };
  const compile = (source: string, flags = ""): RegExp | null => {
    try {
      return new RegExp(source, flags);
    } catch (err) {
      error(err instanceof Error ? err.message : String(err));
      return null;
    }
  };
  const before = errors.length;
  if (!PIPELINE_NAME.test(name)) error(`"${name}" isn't a valid check name. Use letters, digits and _.`);
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    error("A check must be an object.");
    return null;
  }
  const check = raw as Record<string, unknown>;
  for (const field of Object.keys(check).filter((f) => !CHECK_FIELDS.includes(f))) {
    error(`Unknown field "${field}".`);
  }
  const { input, except, message } = check;
  if (input !== undefined && typeof input !== "string") error('"input" must be a string.');
  else if (input !== undefined && !pipelines.has(input)) error(`There's no pipeline called "${input}".`);
  if (typeof message !== "string" || message.trim() === "") error("A check needs a message.");
  const kinds = CHECK_KINDS.filter((k) => check[k] !== undefined);
  if (kinds.length !== 1) error('A check needs exactly one of "require", "forbid" and "syllable".');
  const kind = kinds[0] ?? "require";
  const pattern = check[kind];
  let expanded: string | null = null;
  if (pattern !== undefined && typeof pattern !== "string") error(`"${kind}" must be a string.`);
  else if (pattern === "") error(`"${kind}" is empty.`);
  else if (pattern !== undefined) expanded = expand(pattern);
  let regex: RegExp | null = null;
  let splitter: RegExp | null = null;
  let parts: readonly string[] = [];
  if (expanded !== null && kind === "syllable") {
    const renamed = renameParts(expanded);
    for (const e of renamed.errors) error(e);
    if (renamed.parts.length === 0) error("A syllable regex needs at least one named part, such as (?<vowel>…).");
    const whole = compile(`^(?:${expanded})$`);
    if (whole !== null && whole.test("")) error("A syllable can't be empty, but this regex matches an empty string.");
    if (errors.length === before) {
      regex = compile(`^(?:${renamed.copy})+$`);
      splitter = compile(`${expanded}(?=(?:${renamed.copy})*$)`, "y");
      parts = renamed.parts;
    }
  } else if (expanded !== null) {
    regex = compile(kind === "require" ? `^(?:${expanded})$` : expanded);
  }
  let exceptRegex: RegExp | null = null;
  if (except !== undefined && typeof except !== "string") error('"except" must be a string.');
  else if (except === "") error('"except" is empty.');
  else if (except !== undefined) {
    const exceptExpanded = expand(except);
    if (exceptExpanded !== null) exceptRegex = compile(exceptExpanded);
  }
  if (errors.length > before || regex === null) return null;
  return {
    input: (input as string | undefined) ?? null,
    kind,
    regex,
    except: exceptRegex,
    splitter,
    parts,
    message: message as string,
  };
}

function splitSyllables(check: LoadedCheck, word: string): RegExpExecArray[] | null {
  const splitter = check.splitter;
  if (splitter === null || !check.regex.test(word)) return null;
  const syllables: RegExpExecArray[] = [];
  splitter.lastIndex = 0;
  while (splitter.lastIndex < word.length) {
    const match = splitter.exec(word);
    if (match === null || match[0] === "") return null;
    syllables.push(match);
  }
  return syllables;
}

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

interface Watch {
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

class PipelineRunner {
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

export class PipelineSet {
  readonly #pipelines = new Map<string, ParsedPipeline>();
  readonly #checks = new Map<string, LoadedCheck>();
  readonly #groups: GroupExpander;
  readonly #tables: ReadonlyMap<string, LoadedTable | null>;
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
    this.errors = errors;
  }

  public groupRegex(name: string): RegExp | null {
    if (this.#groups.get(name) === undefined) return null;
    const expanded = this.#groups.expand(`{${name}}`);
    if (expanded.errors.length > 0) return null;
    try {
      return new RegExp(expanded.out);
    } catch {
      return null;
    }
  }

  /** A table, or `null` if there's none by that name or it has errors. */
  public table(name: string): LoadedTable | null {
    return this.#tables.get(name) ?? null;
  }

  public get checks(): ReadonlyMap<string, LoadedCheck> {
    return this.#checks;
  }

  public check(word: string): CheckFailure[] {
    if (this.errors.length > 0) throw new Error("The checks can't run while the pipelines have errors.");
    const inputs = new Map<string, string | Error>();
    const failures: CheckFailure[] = [];
    for (const [name, check] of this.#checks) {
      let text: string | Error = word;
      if (check.input !== null) {
        if (!inputs.has(check.input)) {
          try {
            inputs.set(check.input, this.run(check.input, word));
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

  public syllables(name: string, word: string): SyllableParts[] {
    if (this.errors.length > 0) throw new Error("The checks can't run while the pipelines have errors.");
    const check = this.#checks.get(name);
    if (check === undefined) throw new Error(`There's no check called "${name}".`);
    if (check.kind !== "syllable") throw new Error(`"${name}" isn't a syllable check.`);
    const text = check.input === null ? word : this.run(check.input, word);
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

  public get flags(): readonly string[] {
    const names = new Set<string>();
    for (const pipeline of this.#pipelines.values()) {
      for (const line of pipeline.lines) {
        if (line.kind !== "modifier" || line.name !== "flag" || line.value === null) continue;
        const name = line.value.replace(/^!/, "");
        if (FLAG_NAME.test(name)) names.add(name);
      }
    }
    return [...names].sort();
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

export type EntryPointSource = "declared" | "check" | "unreached";

export interface EntryPoint {
  readonly name: string;
  readonly sources: readonly EntryPointSource[];
  /** The pipelines it runs through `@call`, directly or not. */
  readonly reach: ReadonlySet<string>;
}

/**
 * The pipelines the sites run by name, in config order: the `declared` ones that exist, every check's input, and
 * then, one at a time, the first pipeline that nothing unreached reaches from outside its own cycle.
 */
export function entryPoints(set: PipelineSet, declared: readonly string[]): EntryPoint[] {
  const sources = new Map<string, EntryPointSource[]>();
  const add = (name: string, source: EntryPointSource) => {
    if (!set.has(name)) return;
    const list = sources.get(name) ?? [];
    if (!list.includes(source)) list.push(source);
    sources.set(name, list);
  };
  for (const name of declared) add(name, "declared");
  for (const check of set.checks.values()) if (check.input !== null) add(check.input, "check");

  const reach = new Map(set.names.map((name) => [name, set.reach(name)]));
  const reached = new Set<string>();
  const cover = (name: string) => {
    reached.add(name);
    for (const r of reach.get(name)!) reached.add(r);
  };
  for (const name of sources.keys()) cover(name);
  for (;;) {
    const unreached = set.names.filter((n) => !reached.has(n));
    const root = unreached.find((n) =>
      unreached.every((other) => other === n || !reach.get(other)!.has(n) || reach.get(n)!.has(other)),
    );
    if (root === undefined) break;
    add(root, "unreached");
    cover(root);
  }

  return set.names
    .filter((n) => sources.has(n))
    .map((name) => ({ name, sources: sources.get(name)!, reach: reach.get(name)! }));
}
