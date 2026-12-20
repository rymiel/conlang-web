import { IconName, Intent } from "@blueprintjs/core";

export enum SectionTitle {
  TRANSLATION = "translation",
  USAGE = "usage",
  ETYMOLOGY = "etymology",
  INSTEAD = "instead",
  COORDINATE = "coordinate", // not stored
}

export interface SectionKind {
  readonly title: SectionTitle;
  readonly name: string;
  readonly icon: IconName;
  readonly intent?: Intent;
}

export const SECTION_KINDS: readonly SectionKind[] = [
  { title: SectionTitle.TRANSLATION, name: "Translation", icon: "label" },
  { title: SectionTitle.USAGE, name: "Usage note", icon: "info-sign" },
  { title: SectionTitle.ETYMOLOGY, name: "Etymology", icon: "book" },
  { title: SectionTitle.INSTEAD, name: "Use instead", icon: "flow-end", intent: "danger" },
];

export const COORDINATE_KIND: SectionKind = {
  title: SectionTitle.COORDINATE,
  name: "Coordinate terms",
  icon: "compass",
};

/** The kinds shown as a heading and rich text, which is all but translations. */
export const SIMPLE_SECTIONS = SECTION_KINDS.filter((k) => k.title !== SectionTitle.TRANSLATION);

export function sectionKind(title: string): SectionKind | undefined {
  return SECTION_KINDS.find((k) => k.title === title);
}

/** A word's own sections, then each meaning's. */
export function allSections<S>(entry: {
  readonly sections: readonly S[];
  readonly meanings: readonly { readonly sections: readonly S[] }[];
}): S[] {
  return [...entry.sections, ...entry.meanings.flatMap((m) => m.sections)];
}
