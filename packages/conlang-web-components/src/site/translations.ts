import { ApiSection } from "../apiTypes";
import { SectionTitle } from "./sections";
import { Entry } from "./types";

export interface Example {
  readonly entry: Entry;
  readonly nth: number;
  readonly sections: readonly ApiSection[];
}

export function examplesOf(entries: readonly Entry[]): readonly Example[] {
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
