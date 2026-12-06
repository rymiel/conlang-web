import { PIPELINE_NAME, PipelineError } from "./config";
import { compile, GroupExpander } from "./groups";

const CHECK_FIELDS: readonly string[] = ["input", "require", "forbid", "syllable", "unchanged", "except", "message"];
export const CHECK_KINDS = ["require", "forbid", "syllable", "unchanged"] as const;
export type CheckKind = (typeof CHECK_KINDS)[number];

interface CheckBase {
  readonly input: string | null;
  readonly except: RegExp | null;
  readonly splitter: RegExp | null;
  readonly parts: readonly string[];
  readonly message: string;
}

/** An `unchanged` check has no regex: it compares the input's output with the word. */
export type LoadedCheck = CheckBase &
  (
    | { readonly kind: Exclude<CheckKind, "unchanged">; readonly regex: RegExp }
    | { readonly kind: "unchanged"; readonly regex: null }
  );

/** Whether a word passes the check, given `text`, what the check reads of it. */
export function passes(check: LoadedCheck, word: string, text: string): boolean {
  if (check.except?.test(text)) return true;
  if (check.kind === "unchanged") return text === word;
  return check.regex.test(text) === (check.kind !== "forbid");
}

export interface CheckFailure {
  readonly check: string;
  readonly message: string;
}

export interface CheckLookup {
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

export function loadCheck(
  name: string,
  raw: unknown,
  groups: GroupExpander,
  pipelines: ReadonlySet<string>,
  errors: PipelineError[],
): LoadedCheck | null {
  const error = (message: string) => errors.push({ check: name, message });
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
  if (kinds.length !== 1) error('A check needs exactly one of "require", "forbid", "syllable" and "unchanged".');
  const kind = kinds[0] ?? "require";
  const pattern = check[kind];
  let expanded: string | null = null;
  if (kind === "unchanged") {
    if (pattern !== true) error('"unchanged" must be true.');
    if (input === undefined)
      error("An unchanged check needs an input pipeline, whose output it compares with the word.");
  } else if (pattern !== undefined && typeof pattern !== "string") error(`"${kind}" must be a string.`);
  else if (pattern === "") error(`"${kind}" is empty.`);
  else if (pattern !== undefined) expanded = groups.pattern(pattern, error);
  let regex: RegExp | null = null;
  let splitter: RegExp | null = null;
  let parts: readonly string[] = [];
  if (expanded !== null && kind === "syllable") {
    const renamed = renameParts(expanded);
    for (const e of renamed.errors) error(e);
    if (renamed.parts.length === 0) error("A syllable regex needs at least one named part, such as (?<vowel>…).");
    const whole = compile(`^(?:${expanded})$`, "", error);
    if (whole !== null && whole.test("")) error("A syllable can't be empty, but this regex matches an empty string.");
    if (errors.length === before) {
      regex = compile(`^(?:${renamed.copy})+$`, "", error);
      splitter = compile(`${expanded}(?=(?:${renamed.copy})*$)`, "y", error);
      parts = renamed.parts;
    }
  } else if (expanded !== null) {
    regex = compile(kind === "require" ? `^(?:${expanded})$` : expanded, "", error);
  }
  let exceptRegex: RegExp | null = null;
  if (except !== undefined && typeof except !== "string") error('"except" must be a string.');
  else if (except === "") error('"except" is empty.');
  else if (except !== undefined) exceptRegex = groups.regex(except, "", error);
  if (errors.length > before) return null;
  const base = {
    input: (input as string | undefined) ?? null,
    except: exceptRegex,
    splitter,
    parts,
    message: message as string,
  };
  if (kind === "unchanged") return { ...base, kind, regex: null };
  if (regex === null) return null;
  return { ...base, kind, regex };
}

export function splitSyllables(check: LoadedCheck, word: string): RegExpExecArray[] | null {
  const splitter = check.splitter;
  if (splitter === null || check.regex === null || !check.regex.test(word)) return null;
  const syllables: RegExpExecArray[] = [];
  splitter.lastIndex = 0;
  while (splitter.lastIndex < word.length) {
    const match = splitter.exec(word);
    if (match === null || match[0] === "") return null;
    syllables.push(match);
  }
  return syllables;
}
