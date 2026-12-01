import { Entry, LangConfigData, PipelineInputs, useData } from "@rymiel/conlang-web-components";
import { useMemo } from "react";

import { applyFromSeparatedRoot } from "lang/inflection";
import { markStress, separateRoot } from "lang/paradigm";

export interface InflEntry {
  word: string;
  old: boolean;
  form: number;
  original: Entry;
}

export interface InflForms {
  readonly all: readonly InflEntry[];
  readonly byWord: ReadonlyMap<string, readonly InflEntry[]>;
}

function inflect(entries: readonly Entry[], config: LangConfigData): InflForms {
  const all: InflEntry[] = [];
  const normalize = config.transform("normalize");
  for (const i of entries) {
    if (i.paradigm === null) continue;

    if (i.irregular) {
      i.irregular.current.forEach((f, fi) => all.push({ word: f, form: fi, original: i, old: false }));
      i.irregular.old.forEach((f, fi) => all.push({ word: f, form: fi, original: i, old: true }));
    } else {
      const s = separateRoot(i.lemma, i.paradigm);
      if (s === null) throw new Error("Failed to separate root");

      const forms = applyFromSeparatedRoot(s, markStress(i), normalize);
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

const cache = new WeakMap<readonly Entry[], InflForms>();

function getInflForms(entries: readonly Entry[], config: LangConfigData): InflForms {
  let forms = cache.get(entries);
  if (forms === undefined) {
    forms = inflect(entries, config);
    cache.set(entries, forms);
  }
  return forms;
}

export function useInflForms(): InflForms {
  const { entries, config } = useData();
  return getInflForms(entries, config);
}

export function useInflEntries(): readonly InflEntry[] {
  return useInflForms().all;
}

export function usePipelineInputs(): PipelineInputs {
  const { entries, config } = useData();
  return useMemo(
    () => ({
      inflected: {
        name: "Inflected",
        get: () =>
          getInflForms(entries, config).all.map((e) => ({
            key: `"${e.original.hash}"-${e.form}-${e.old}`,
            text: e.word,
            entry: { lemma: e.word, part: e.original.part },
          })),
      },
    }),
    [entries, config],
  );
}
