import { ApiBase, LangWordFields } from "../apiTypes";
import { prefixSplit } from "../dictionary";
import { sameFields } from "../util";
import { MeaningFields, WordFields } from "./types";

export interface MeaningDraft {
  /** Keeps a row's identity while rows are added and removed. */
  readonly key: number;
  readonly fields: MeaningFields;
  readonly hash?: string;
}

export interface NewWordDraft {
  readonly fields: WordFields;
  readonly meanings: readonly MeaningDraft[];
  readonly hash?: string;
}

let nextKey = 0;

export function meaningDraft(fields: MeaningFields = { eng: "" }): MeaningDraft {
  return { key: nextKey++, fields };
}

function readMeanings(eng: string | null): MeaningDraft[] {
  if (eng === null) return [meaningDraft()];
  return eng.split(";").map((meaning) => {
    const [prefix, text] = prefixSplit(meaning.trim());
    return meaningDraft({ eng: text, prefix });
  });
}

/**
 * The draft a new word starts with, from the page's query: `lemma`, `part`, `gloss`, and `eng` with one meaning per
 * `;`-separated part, each with an optional `(prefix)`. Without `eng`, it has one empty meaning.
 */
export function draftFromQuery(query: URLSearchParams, siteFields: Partial<LangWordFields> = {}): NewWordDraft {
  const gloss = query.get("gloss");
  return {
    fields: {
      lemma: query.get("lemma") ?? "",
      part: query.get("part") ?? "",
      gloss: gloss === null || gloss === "" ? undefined : gloss,
      ...siteFields,
    },
    meanings: readMeanings(query.get("eng")),
  };
}

export function sameDraft(a: NewWordDraft, b: NewWordDraft): boolean {
  const values = (d: NewWordDraft) => ({ fields: d.fields, meanings: d.meanings.map((m) => m.fields) });
  return sameFields(values(a), values(b));
}

export type CreateRecord = (
  endpoint: "/word" | "/meaning",
  query: Readonly<Record<string, string>>,
  fields: object,
) => Promise<ApiBase>;

/**
 * Creates each record of the draft that has no hash yet: the word, then each meaning. After each one, calls
 * `progress` with the draft holding its hash, so a failure partway leaves a draft that a second call finishes without
 * creating anything twice. Returns the word's hash.
 */
export async function createDraft(
  draft: NewWordDraft,
  create: CreateRecord,
  progress: (draft: NewWordDraft) => void,
): Promise<string> {
  let current = draft;
  const update = (next: NewWordDraft) => {
    current = next;
    progress(next);
  };

  let word = current.hash;
  if (word === undefined) {
    word = (await create("/word", {}, current.fields)).hash;
    update({ ...current, hash: word });
  }
  for (const meaning of draft.meanings) {
    if (meaning.hash !== undefined) continue;
    const { hash } = await create("/meaning", { to: word }, meaning.fields);
    update({ ...current, meanings: current.meanings.map((m) => (m.key === meaning.key ? { ...m, hash } : m)) });
  }
  return word;
}
