import { FullEntry, useData } from "@rymiel/conlang-web-components";
import { useMemo } from "react";

import { applyFromSeparatedRoot } from "lang/inflection";
import { markStress, separateRoot } from "lang/paradigm";

export interface InflEntry {
  word: string;
  old: boolean;
  form: number;
  original: FullEntry;
}

export function useInflEntries() {
  const { entries, config } = useData();
  return useMemo(() => {
    const infls: InflEntry[] = [];
    for (const i of entries) {
      if (i.paradigm === null) continue;

      if (i.irregular) {
        i.irregular.current.forEach((f, fi) => infls.push({ word: f, form: fi, original: i, old: false }));
        i.irregular.old.forEach((f, fi) => infls.push({ word: f, form: fi, original: i, old: true }));
      } else {
        const s = separateRoot(i.lemma, i.paradigm);
        if (s === null) throw new Error("Failed to separate root");

        const forms = applyFromSeparatedRoot(s, markStress(i), config.normalize);
        forms.cur.forEach((f, fi) => infls.push({ word: f, form: fi, original: i, old: false }));
        forms.old.forEach((f, fi) => infls.push({ word: f, form: fi, original: i, old: true }));
      }
    }
    return infls;
  }, [entries, config]);
}
