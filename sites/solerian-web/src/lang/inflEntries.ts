import { FullEntry, LangConfigData, useData } from "@rymiel/conlang-web-components";

import { applyFromSeparatedRoot } from "lang/inflection";
import { markStress, separateRoot } from "lang/paradigm";

export interface InflEntry {
  word: string;
  old: boolean;
  form: number;
  original: FullEntry;
}

export interface InflForms {
  readonly all: readonly InflEntry[];
  readonly byWord: ReadonlyMap<string, readonly InflEntry[]>;
}

function inflect(entries: readonly FullEntry[], config: LangConfigData): InflForms {
  const all: InflEntry[] = [];
  for (const i of entries) {
    if (i.paradigm === null) continue;

    if (i.irregular) {
      i.irregular.current.forEach((f, fi) => all.push({ word: f, form: fi, original: i, old: false }));
      i.irregular.old.forEach((f, fi) => all.push({ word: f, form: fi, original: i, old: true }));
    } else {
      const s = separateRoot(i.lemma, i.paradigm);
      if (s === null) throw new Error("Failed to separate root");

      const forms = applyFromSeparatedRoot(s, markStress(i), config.normalize);
      forms.cur.forEach((f, fi) => all.push({ word: f, form: fi, original: i, old: false }));
      forms.old.forEach((f, fi) => all.push({ word: f, form: fi, original: i, old: true }));
    }
  }
  const byWord = new Map<string, InflEntry[]>();
  for (const i of all) {
    const forms = byWord.get(i.word);
    if (forms === undefined) byWord.set(i.word, [i]);
    else forms.push(i);
  }
  return { all, byWord };
}

const cache = new WeakMap<readonly FullEntry[], InflForms>();

export function useInflForms(): InflForms {
  const { entries, config } = useData();
  let forms = cache.get(entries);
  if (forms === undefined) {
    forms = inflect(entries, config);
    cache.set(entries, forms);
  }
  return forms;
}

export function useInflEntries(): readonly InflEntry[] {
  return useInflForms().all;
}
