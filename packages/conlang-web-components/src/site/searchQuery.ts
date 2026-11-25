export type TermForm = "word" | "phrase" | "phonemic" | "phonetic";

export interface QueryTerm {
  readonly negated: boolean;
  readonly keyword: string | null;
  readonly exact: boolean;
  readonly form: TermForm;
  /** Without its quotes or brackets, with runs of spaces collapsed. */
  readonly value: string;
  /** The term as typed, for warnings. */
  readonly text: string;
}

const KEYWORD = /^(\p{L}+):/u;
const SPACE = /\s/u;
const CLOSING = { '"': '"', "/": "/", "[": "]" } as const;
const FORMS = { '"': "phrase", "/": "phonemic", "[": "phonetic" } as const;

/**
 * Splits a query into terms: `[-] [keyword:] [!] value`. `isKeyword` gets a lowercased name, and an unknown keyword
 * is plain text. Terms with nothing left to search for, such as `part:`, a lone `!` or `""`, are left out.
 */
export function parseQuery(query: string, isKeyword: (name: string) => boolean): QueryTerm[] {
  const keywordAt = (i: number): string | null => {
    const match = KEYWORD.exec(query.slice(i));
    return match !== null && isKeyword(match[1].toLowerCase()) ? match[1] : null;
  };

  const terms: QueryTerm[] = [];
  let i = 0;
  while (i < query.length) {
    if (SPACE.test(query[i])) {
      i++;
      continue;
    }
    const start = i;

    // A bare `-ŋa` is a suffix, so `-` negates only what can't start a word.
    let negated = false;
    const next = query[i + 1];
    if (query[i] === "-" && next !== undefined && ('"!/['.includes(next) || keywordAt(i + 1) !== null)) {
      negated = true;
      i++;
    }

    let keyword: string | null = null;
    const name = keywordAt(i);
    if (name !== null) {
      keyword = name.toLowerCase();
      i += name.length + 1;
    }

    let exact = false;
    if (query[i] === "!") {
      exact = true;
      i++;
    }

    let form: TermForm = "word";
    let value: string;
    const open = query[i];
    if (open === '"' || (keyword === null && (open === "/" || open === "["))) {
      form = FORMS[open];
      const close = query.indexOf(CLOSING[open], i + 1);
      const end = close === -1 ? query.length : close;
      value = query.slice(i + 1, end);
      i = close === -1 ? query.length : close + 1;
    } else {
      let end = i;
      while (end < query.length && !SPACE.test(query[end])) end++;
      value = query.slice(i, end);
      i = end;
    }

    value = value.replace(/\s+/gu, " ").trim();
    if (value === "") continue;
    terms.push({ negated, keyword, exact, form, value, text: query.slice(start, i) });
  }
  return terms;
}
