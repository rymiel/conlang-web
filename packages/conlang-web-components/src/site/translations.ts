import { cached } from "../util";
import { SectionTitle } from "./sections";
import { FullEntry, FullSection } from "./types";

export interface Example {
  readonly entry: FullEntry;
  readonly nth: number;
  readonly sections: readonly FullSection[];
}

export function useExamples(entries: readonly FullEntry[]): readonly Example[] {
  return entries.flatMap((e) =>
    e.meanings
      .map((m, mi) => {
        const s = m.sections.filter((s) => s.title === SectionTitle.TRANSLATION);
        if (s.length === 0) return null;
        return { entry: e, nth: mi + 1, sections: s };
      })
      .filter((i) => i !== null),
  );
}

export interface Translation {
  readonly entry: FullEntry;
  readonly section: FullSection;
}

const translationCache = new WeakMap<readonly FullEntry[], ReadonlyMap<string, Translation>>();

function indexTranslations(entries: readonly FullEntry[]): ReadonlyMap<string, Translation> {
  const index = new Map<string, Translation>();
  for (const entry of entries) {
    for (const section of [...entry.sections, ...entry.meanings.flatMap((m) => m.sections)]) {
      if (section.title === SectionTitle.TRANSLATION) index.set(section.hash, { entry, section });
    }
  }
  return index;
}

export function findTranslation(entries: readonly FullEntry[], hash: string): Translation | undefined {
  return cached(translationCache, entries, () => indexTranslations(entries)).get(hash);
}
