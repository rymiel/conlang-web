import { plural } from "../../util";
import { EMPTY, GROUP_NAME, isObject, isStringList, PipelineError, PipelineGroup } from "./config";

export const GROUP_REFERENCE = /^\{([A-Za-z_]+)\}/;
export const WHOLE_GROUP_REFERENCE = /^\{([A-Za-z_]+)\}$/;
export const COLUMN_REFERENCE = /^\{([A-Za-z_]+)\.([A-Za-z_]+)\}/;
export const WHOLE_COLUMN_REFERENCE = /^\{([A-Za-z_]+)\.([A-Za-z_]+)\}$/;
const ESCAPE = /\\u([0-9A-Fa-f]{4})/g;
const BAD_ESCAPE = /\\u(?![0-9A-Fa-f]{4})/;
const MAX_DEPTH = 20;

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

export function badEscape(text: string): string {
  return `In "${text}", "\\u" must be followed by four hex digits.`;
}

export type LoadedTable = ReadonlyMap<string, readonly string[]>;

type ColumnLookup = { readonly items: readonly string[] } | { readonly error: ExpansionError };

type Report = (message: string) => void;

export function compile(source: string, flags: string, report: Report): RegExp | null {
  try {
    return new RegExp(source, flags);
  } catch (err) {
    report(err instanceof Error ? err.message : String(err));
    return null;
  }
}

export class GroupExpander {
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

  /**
   * `pattern` with its groups and columns expanded, or `null` if it has errors. Errors from a broken group aren't
   * reported.
   */
  public pattern(pattern: string, report: Report): string | null {
    const { out, errors } = this.expand(pattern);
    for (const e of errors) if (!e.nested) report(e.message);
    return errors.length === 0 ? out : null;
  }

  public regex(pattern: string, flags: string, report: Report): RegExp | null {
    const expanded = this.pattern(pattern, report);
    return expanded === null ? null : compile(expanded, flags, report);
  }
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

export function loadTables(raw: unknown, errors: PipelineError[]): Map<string, LoadedTable | null> {
  const tables = new Map<string, LoadedTable | null>();
  if (raw === undefined) return tables;
  if (!isObject(raw)) {
    errors.push({ message: '"tables" must be an object.' });
    return tables;
  }
  for (const [name, value] of Object.entries(raw)) tables.set(name, loadTable(name, value, errors));
  return tables;
}

export function loadGroups(raw: unknown, tables: ReadonlyMap<string, LoadedTable | null>, errors: PipelineError[]) {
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
