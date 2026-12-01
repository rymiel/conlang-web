import {
  COLUMN_REFERENCE,
  CONTEXT_FOCUS,
  DIRECTIVE,
  EMPTY,
  GROUP_REFERENCE,
  MODIFIERS,
  STEPS,
  WHOLE_COLUMN_REFERENCE,
  WHOLE_GROUP_REFERENCE,
} from "./pipeline";

export type TokenType =
  | "comment"
  | "modifier"
  | "step"
  | "unknown-directive"
  | "pipeline"
  | "check"
  | "flag"
  | "negation"
  | "form"
  | "arrow"
  | "slash"
  | "focus"
  | "empty"
  | "reference"
  | "brace"
  | "group"
  | "table"
  | "column"
  | "dot"
  | "escape"
  | "bad-escape"
  | "class"
  | "paren"
  | "quantifier"
  | "alternation"
  | "anchor"
  | "substitution";

export interface Token {
  readonly from: number;
  readonly to: number;
  readonly type: TokenType;
}

const UNICODE_ESCAPE = /^\\u[0-9A-Fa-f]{4}/;
const PAREN = /^\((?:\?(?::|=|!|<=|<!|<[A-Za-z_][A-Za-z0-9_]*>))?/;
const QUANTIFIER = /^\{\d+(?:,\d*)?\}/;
const SUBSTITUTION = /^\$(?:\d{1,2}|[&`'$]|<[A-Za-z_][A-Za-z0-9_]*>)/;

class Tokens {
  readonly list: Token[] = [];

  add(from: number, length: number, type: TokenType) {
    if (length > 0) this.list.push({ from, to: from + length, type });
  }

  reference(match: RegExpExecArray, at: number) {
    const [whole, first, second] = match;
    this.add(at, whole.length, "reference");
    this.add(at, 1, "brace");
    if (second === undefined) {
      this.add(at + 1, first.length, "group");
    } else {
      this.add(at + 1, first.length, "table");
      this.add(at + 1 + first.length, 1, "dot");
      this.add(at + 2 + first.length, second.length, "column");
    }
    this.add(at + whole.length - 1, 1, "brace");
  }

  regex(text: string, offset: number) {
    let inClass = false;
    let i = 0;
    while (i < text.length) {
      const rest = text.slice(i);
      const at = offset + i;
      const c = text[i];
      if (c === "\\") {
        const length = UNICODE_ESCAPE.test(rest) ? 6 : Math.min(2, rest.length);
        this.add(at, length, "escape");
        i += length;
        continue;
      }
      if (c === "{") {
        const reference = COLUMN_REFERENCE.exec(rest) ?? GROUP_REFERENCE.exec(rest);
        if (reference !== null) {
          this.reference(reference, at);
          i += reference[0].length;
          continue;
        }
        const quantifier = inClass ? null : QUANTIFIER.exec(rest);
        if (quantifier !== null) {
          this.add(at, quantifier[0].length, "quantifier");
          i += quantifier[0].length;
          continue;
        }
      }
      let length = 1;
      if (inClass) {
        if (c === "]") {
          this.add(at, 1, "class");
          inClass = false;
        }
      } else if (c === "[") {
        length = text[i + 1] === "^" ? 2 : 1;
        this.add(at, length, "class");
        inClass = true;
      } else if (c === "(") {
        length = PAREN.exec(rest)![0].length;
        this.add(at, length, "paren");
      } else if (c === ")") {
        this.add(at, 1, "paren");
      } else if (c === "*" || c === "+" || c === "?") {
        this.add(at, 1, "quantifier");
      } else if (c === "|") {
        this.add(at, 1, "alternation");
      } else if (c === "^" || c === "$" || c === ".") {
        this.add(at, 1, "anchor");
      }
      i += length;
    }
  }

  replacement(text: string, offset: number) {
    const reference = WHOLE_COLUMN_REFERENCE.exec(text) ?? WHOLE_GROUP_REFERENCE.exec(text);
    if (reference !== null) {
      this.reference(reference, offset);
      return;
    }
    let i = 0;
    while (i < text.length) {
      const rest = text.slice(i);
      const at = offset + i;
      if (rest.startsWith("\\u")) {
        const good = UNICODE_ESCAPE.test(rest);
        this.add(at, good ? 6 : 2, good ? "escape" : "bad-escape");
        i += good ? 6 : 2;
        continue;
      }
      const substitution = SUBSTITUTION.exec(rest);
      if (substitution !== null) {
        this.add(at, substitution[0].length, "substitution");
        i += substitution[0].length;
        continue;
      }
      i++;
    }
  }

  side(text: string, offset: number, kind: "regex" | "replacement", empty: boolean) {
    const lead = text.length - text.trimStart().length;
    const trimmed = text.trim();
    if (empty && trimmed === EMPTY) this.add(offset + lead, EMPTY.length, "empty");
    else this[kind](trimmed, offset + lead);
  }

  rule(text: string, offset: number) {
    const arrow = text.indexOf(" -> ");
    if (arrow < 0) {
      this.regex(text, offset);
      return;
    }
    this.side(text.slice(0, arrow), offset, "regex", true);
    this.add(offset + arrow + 1, 2, "arrow");
    const rest = text.slice(arrow + 4);
    const restStart = offset + arrow + 4;
    const slash = rest.indexOf(" / ");
    if (slash < 0) {
      this.side(rest, restStart, "replacement", true);
      return;
    }
    this.side(rest.slice(0, slash), restStart, "replacement", true);
    this.add(restStart + slash + 1, 1, "slash");
    const context = rest.slice(slash + 3);
    const contextStart = restStart + slash + 3;
    const focus = [...context.matchAll(CONTEXT_FOCUS)];
    if (focus.length !== 1) {
      this.regex(context, contextStart);
      return;
    }
    const index = focus[0].index;
    this.side(context.slice(0, index), contextStart, "regex", false);
    this.add(contextStart + index, 1, "focus");
    this.side(context.slice(index + 1), contextStart + index + 1, "regex", false);
  }

  directive(text: string, offset: number) {
    const match = DIRECTIVE.exec(text)!;
    const name = match[1];
    const value = match[2];
    this.add(
      offset,
      name.length + 1,
      MODIFIERS.includes(name) ? "modifier" : STEPS.includes(name) ? "step" : "unknown-directive",
    );
    if (value === undefined) return;
    const at = offset + text.length - value.length;
    switch (name) {
      case "if":
      case "unless":
        this.regex(value, at);
        break;
      case "flag": {
        const negated = value.startsWith("!");
        if (negated) this.add(at, 1, "negation");
        this.add(at + (negated ? 1 : 0), value.length - (negated ? 1 : 0), "flag");
        break;
      }
      case "call":
        this.add(at, value.length, "pipeline");
        break;
      case "syllabify":
        this.add(at, value.length, "check");
        break;
      case "unicode":
        this.add(at, value.length, "form");
        break;
    }
  }
}

export function tokenizeLine(line: string): readonly Token[] {
  const offset = line.length - line.trimStart().length;
  const text = line.trim();
  const tokens = new Tokens();
  if (text.startsWith("#")) tokens.add(offset, text.length, "comment");
  else if (text.startsWith("@")) tokens.directive(text, offset);
  else if (text !== "") tokens.rule(text, offset);
  return tokens.list;
}
