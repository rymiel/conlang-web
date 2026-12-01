import { ApiSection } from "../apiTypes";
import { cached } from "../util";
import { allSections, SectionTitle } from "./sections";
import { Entry } from "./types";

export interface Example {
  readonly entry: Entry;
  readonly nth: number;
  readonly sections: readonly ApiSection[];
}

export function useExamples(entries: readonly Entry[]): readonly Example[] {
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

export function hasTranslations(entries: readonly Entry[]): boolean {
  return entries.some((e) => e.meanings.some((m) => m.sections.some((s) => s.title === SectionTitle.TRANSLATION)));
}

export interface Translation {
  readonly entry: Entry;
  readonly section: ApiSection;
}

const translationCache = new WeakMap<readonly Entry[], ReadonlyMap<string, Translation>>();

function indexTranslations(entries: readonly Entry[]): ReadonlyMap<string, Translation> {
  const index = new Map<string, Translation>();
  for (const entry of entries) {
    for (const section of allSections(entry)) {
      if (section.title === SectionTitle.TRANSLATION) index.set(section.hash, { entry, section });
    }
  }
  return index;
}

export function findTranslation(entries: readonly Entry[], hash: string): Translation | undefined {
  return cached(translationCache, entries, () => indexTranslations(entries)).get(hash);
}
