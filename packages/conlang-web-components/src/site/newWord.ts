import { ApiBase, CollocationMember, Descendants } from "../apiTypes";
import { prefixSplit } from "../dictionary";
import { sameFields } from "../util";
import { type LanguageId } from "./languages";
import { MeaningFields, SectionFields, WordFields } from "./types";

/** `key` keeps a row's identity while rows are added and removed. */
interface Row<F> {
  readonly key: number;
  readonly fields: F;
  readonly hash?: string;
}

export type SectionDraft = Row<SectionFields>;

export interface MeaningDraft extends Row<MeaningFields> {
  readonly sections: readonly SectionDraft[];
}

export interface NewWordDraft {
  readonly fields: WordFields;
  readonly sections: readonly SectionDraft[];
  readonly meanings: readonly MeaningDraft[];
  readonly hash?: string;
}

let nextKey = 0;

export function meaningDraft(fields: MeaningFields = { eng: "" }): MeaningDraft {
  return { key: nextKey++, fields, sections: [] };
}

export function sectionDraft(fields: SectionFields): SectionDraft {
  return { key: nextKey++, fields };
}

function readMeanings(eng: string | null): MeaningDraft[] {
  if (eng === null) return [meaningDraft()];
  return eng.split(";").map((meaning) => {
    const [prefix, text] = prefixSplit(meaning.trim());
    return meaningDraft({ eng: text, prefix });
  });
}

function readMembers(members: string | null): CollocationMember[] {
  if (members === null) return [];
  return members.split(",").flatMap((member) => {
    const [word, meaning = ""] = member.split("#");
    return word === "" ? [] : [{ word, meaning }];
  });
}

/**
 * The draft a new word starts with, from the page's query: `lemma`, `part`, `gloss`, and `eng` with one meaning per
 * `;`-separated part, each with an optional `(prefix)`. Without `eng`, it has one empty meaning. Each of `descendants`
 * is a parameter named after it, with the hash of the word to link. `members` is a `,`-separated list of collocation
 * members, each `<hash>#<meaning>`. The word starts with `sections`.
 */
export function draftFromQuery(
  query: URLSearchParams,
  descendants: readonly LanguageId[] = [],
  sections: readonly SectionFields[] = [],
): NewWordDraft {
  const gloss = query.get("gloss");
  const members = readMembers(query.get("members"));
  const links: Descendants = {};
  for (const id of descendants) {
    const word = query.get(id);
    if (word) links[id] = { word };
  }
  return {
    fields: {
      lemma: query.get("lemma") ?? "",
      part: query.get("part") ?? "",
      gloss: gloss === null || gloss === "" ? undefined : gloss,
      ...(Object.keys(links).length > 0 && { descendants: links }),
      ...(members.length > 0 && { members }),
    },
    sections: sections.map(sectionDraft),
    meanings: readMeanings(query.get("eng")),
  };
}

export function sameDraft(a: NewWordDraft, b: NewWordDraft): boolean {
  const fields = <F>(rows: readonly Row<F>[]) => rows.map((r) => r.fields);
  const values = (d: NewWordDraft) => ({
    fields: d.fields,
    sections: fields(d.sections),
    meanings: d.meanings.map((m) => ({ fields: m.fields, sections: fields(m.sections) })),
  });
  return sameFields(values(a), values(b));
}

/** Every section of the draft, the word's first. */
export function draftSections(draft: NewWordDraft): readonly SectionDraft[] {
  return [...draft.sections, ...draft.meanings.flatMap((m) => m.sections)];
}

/** The draft without its unsaved sections that `empty` picks. */
export function cullSections(draft: NewWordDraft, empty: (fields: SectionFields) => boolean): NewWordDraft {
  const keep = (sections: readonly SectionDraft[]) => sections.filter((s) => s.hash !== undefined || !empty(s.fields));
  return {
    ...draft,
    sections: keep(draft.sections),
    meanings: draft.meanings.map((m) => ({ ...m, sections: keep(m.sections) })),
  };
}

export type CreateRecord = (
  endpoint: "/word" | "/meaning" | "/section",
  query: Readonly<Record<string, string>>,
  fields: object,
) => Promise<ApiBase>;

function withHash<R extends Row<unknown>>(rows: readonly R[], key: number, hash: string): R[] {
  return rows.map((r) => (r.key === key ? { ...r, hash } : r));
}

/**
 * Creates each record of the draft that has no hash yet: the word, then its sections, then each meaning followed by
 * its sections. After each one, calls `progress` with the draft holding its hash, so a failure partway leaves a draft
 * that a second call finishes without creating anything twice. Returns the word's hash.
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
  const updateMeaning = (key: number, change: (m: MeaningDraft) => MeaningDraft) =>
    update({ ...current, meanings: current.meanings.map((m) => (m.key === key ? change(m) : m)) });

  let word = current.hash;
  if (word === undefined) {
    word = (await create("/word", {}, current.fields)).hash;
    update({ ...current, hash: word });
  }
  for (const section of draft.sections) {
    if (section.hash !== undefined) continue;
    const { hash } = await create("/section", { to: word }, section.fields);
    update({ ...current, sections: withHash(current.sections, section.key, hash) });
  }
  for (const meaning of draft.meanings) {
    let to = meaning.hash;
    if (to === undefined) {
      to = (await create("/meaning", { to: word }, meaning.fields)).hash;
      const hash = to;
      updateMeaning(meaning.key, (m) => ({ ...m, hash }));
    }
    for (const section of meaning.sections) {
      if (section.hash !== undefined) continue;
      const { hash } = await create("/section", { to }, section.fields);
      updateMeaning(meaning.key, (m) => ({ ...m, sections: withHash(m.sections, section.key, hash) }));
    }
  }
  return word;
}
