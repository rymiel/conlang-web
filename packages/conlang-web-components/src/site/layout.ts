import { WORD_LINK } from "./links";

/** The order of a word's meanings and sections, as the layout endpoint takes it. */
export interface Layout {
  readonly meanings: readonly { readonly hash: string; readonly sections: readonly string[] }[];
  readonly sections: readonly string[];
}

interface Sectionable {
  readonly hash: string;
  readonly sections: readonly { readonly hash: string }[];
}

export function layoutOf(entry: Sectionable & { readonly meanings: readonly Sectionable[] }): Layout {
  return {
    meanings: entry.meanings.map((m) => ({ hash: m.hash, sections: m.sections.map((s) => s.hash) })),
    sections: entry.sections.map((s) => s.hash),
  };
}

export function sameLayout(a: Layout, b: Layout): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export type Direction = -1 | 1;

const UNESCAPED_LINK = new RegExp(`(?<!\\\\)${WORD_LINK.source}`, "g");

/** Swaps a meaning with its neighbour, with its sections. Unchanged at either end. */
export function moveMeaning(layout: Layout, hash: string, dir: Direction): Layout {
  const i = layout.meanings.findIndex((m) => m.hash === hash);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= layout.meanings.length) return layout;
  const meanings = [...layout.meanings];
  [meanings[i], meanings[j]] = [meanings[j], meanings[i]];
  return { ...layout, meanings };
}

/**
 * Steps a section through the outline, where the meanings come in order, each followed by its sections, and the word's
 * sections come last. It swaps with a neighbouring section in the same list. At either end of its list it passes the
 * next parent's line instead, joining that parent's list at the near end. Unchanged at either end of the outline.
 */
export function moveSection(layout: Layout, hash: string, dir: Direction): Layout {
  const lists = [...layout.meanings.map((m) => [...m.sections]), [...layout.sections]];
  const p = lists.findIndex((l) => l.includes(hash));
  if (p < 0) return layout;
  const list = lists[p];
  const i = list.indexOf(hash);
  const j = i + dir;
  if (j >= 0 && j < list.length) {
    [list[i], list[j]] = [list[j], list[i]];
  } else {
    const q = p + dir;
    if (q < 0 || q >= lists.length) return layout;
    list.splice(i, 1);
    if (dir < 0) lists[q].push(hash);
    else lists[q].unshift(hash);
  }
  return {
    meanings: layout.meanings.map((m, k) => ({ ...m, sections: lists[k] })),
    sections: lists[lists.length - 1],
  };
}

export function canMoveSection(layout: Layout, hash: string, dir: Direction): boolean {
  return moveSection(layout, hash, dir) !== layout;
}

/** A text section's first line, with each word link replaced by its label, or by what `word` gives for its hash. */
export function textSummary(content: string, word: (hash: string) => string | undefined): string {
  return (content.split("\n").find((l) => l.trim()) ?? "")
    .replaceAll(UNESCAPED_LINK, (link, language: string | undefined, hash: string, label: string | undefined) => {
      if (label !== undefined) return label;
      return (language === undefined ? word(hash) : undefined) ?? link;
    })
    .replaceAll("\\[", "[")
    .trim();
}
