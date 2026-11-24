import { useData, useSite } from "./context";
import { parseWordLinks } from "./links";
import { SectionTitle } from "./sections";
import { Example, useExamples } from "./translations";
import { FullEntry, FullSection } from "./types";

export interface Mention {
  readonly entry: FullEntry;
  readonly meaning: number | undefined;
  readonly section: FullSection;
}

export interface LinkIndex {
  readonly sections: ReadonlyMap<string, readonly Mention[]>;
  readonly docs: ReadonlySet<string>;
}

export interface ExampleUsage {
  readonly entry: FullEntry;
  readonly nth: number;
  readonly section: FullSection;
  readonly segments: ReadonlySet<number>;
}

export type ExampleIndex = ReadonlyMap<string, readonly ExampleUsage[]>;

export interface ExampleToken {
  readonly segment: number;
  readonly words: readonly string[];
}

const UNINDEXED_SECTIONS: ReadonlySet<string> = new Set([SectionTitle.TRANSLATION, SectionTitle.COORDINATE]);
const SEGMENT_SEP = /([ =])/;
const PUNCTUATION = /[“”(),?!.]/g;
const LEADING_PUNCTUATION = /^[“(]*/;
const INFIX = /<([^>]*)>/g;

export function linkKey(language: string, hash: string): string {
  return `${language}:${hash}`;
}

function linkKeys(text: string, language: string): Set<string> {
  return new Set(parseWordLinks(text).map((link) => linkKey(link.language ?? language, link.hash)));
}

export function indexLinks(entries: readonly FullEntry[], docs: string, language: string): LinkIndex {
  const sections = new Map<string, Mention[]>();
  const add = (entry: FullEntry, meaning: number | undefined, section: FullSection) => {
    if (UNINDEXED_SECTIONS.has(section.title)) return;
    for (const key of linkKeys(section.content, language)) {
      let mentions = sections.get(key);
      if (mentions === undefined) {
        mentions = [];
        sections.set(key, mentions);
      }
      mentions.push({ entry, meaning, section });
    }
  };
  for (const entry of entries) {
    entry.meanings.forEach((m, i) => m.sections.forEach((s) => add(entry, i + 1, s)));
    entry.sections.forEach((s) => add(entry, undefined, s));
  }
  return { sections, docs: linkKeys(docs, language) };
}

export function mentionsOf(index: LinkIndex, language: string, entry: Pick<FullEntry, "hash">): readonly Mention[] {
  return (index.sections.get(linkKey(language, entry.hash)) ?? []).filter((m) => m.entry.hash !== entry.hash);
}

export interface Derivation {
  readonly entry: FullEntry;
  readonly children: readonly Derivation[];
}

export function derivedTerms(index: LinkIndex, language: string, entry: Pick<FullEntry, "hash">): Derivation[] {
  const visit = (from: Pick<FullEntry, "hash">, path: ReadonlySet<string>): Derivation[] => {
    const seen = new Set<string>();
    const derived: Derivation[] = [];
    for (const { entry, section } of mentionsOf(index, language, from)) {
      if (section.title !== SectionTitle.ETYMOLOGY || path.has(entry.hash) || seen.has(entry.hash)) continue;
      seen.add(entry.hash);
      derived.push({ entry, children: visit(entry, new Set([...path, entry.hash])) });
    }
    return derived;
  };
  return visit(entry, new Set([entry.hash]));
}

export function exampleTokens(source: string): ExampleToken[] {
  return source.split(SEGMENT_SEP).flatMap((segment, i) => {
    if (i % 2 === 1) return [];
    const clean = segment.replaceAll("*", "").replaceAll("-", "").replace(PUNCTUATION, "");
    const infixes = [...clean.matchAll(INFIX)].map((m) => m[1]);
    const word = clean.replace(INFIX, "").replaceAll("_", " ");
    const parts = word.includes(" ") ? word.split(" ") : [];
    const words = [...new Set([word, ...parts, ...infixes])].filter((w) => w !== "");
    return words.length > 0 ? [{ segment: i, words }] : [];
  });
}

export function markSource(source: string, segments: ReadonlySet<number>): string {
  return source
    .split(SEGMENT_SEP)
    .map((segment, i) => {
      const bare = segment.replaceAll("*", "");
      return segments.has(i) ? bare.replace(LEADING_PUNCTUATION, "$&*") : bare;
    })
    .join("");
}

export function indexExamples(
  examples: readonly Example[],
  lookup: (word: string) => readonly FullEntry[],
): ExampleIndex {
  const cache = new Map<string, readonly FullEntry[]>();
  const cachedLookup = (word: string) => {
    let found = cache.get(word);
    if (found === undefined) {
      found = lookup(word);
      cache.set(word, found);
    }
    return found;
  };
  const index = new Map<string, ExampleUsage[]>();
  for (const { entry, nth, sections } of examples) {
    for (const section of sections) {
      const matched = new Map<string, Set<number>>();
      for (const { segment, words } of exampleTokens(section.content.split("\n", 1)[0])) {
        for (const found of words.flatMap(cachedLookup)) {
          let segments = matched.get(found.hash);
          if (segments === undefined) {
            segments = new Set();
            matched.set(found.hash, segments);
          }
          segments.add(segment);
        }
      }
      for (const [hash, segments] of matched) {
        let usages = index.get(hash);
        if (usages === undefined) {
          usages = [];
          index.set(hash, usages);
        }
        usages.push({ entry, nth, section, segments });
      }
    }
  }
  return index;
}

const linkCache = new WeakMap<readonly FullEntry[], LinkIndex>();
const exampleCache = new WeakMap<readonly FullEntry[], ExampleIndex>();

function cached<V>(cache: WeakMap<readonly FullEntry[], V>, entries: readonly FullEntry[], build: () => V): V {
  let value = cache.get(entries);
  if (value === undefined) {
    value = build();
    cache.set(entries, value);
  }
  return value;
}

export function useLinkIndex(): LinkIndex {
  const { entries, config } = useData();
  const { id } = useSite();
  return cached(linkCache, entries, () => indexLinks(entries, config.docs, id));
}

export function useExampleIndex(): ExampleIndex {
  const { entries } = useData();
  const { useReverseLookup } = useSite();
  const { lookup } = useReverseLookup(entries);
  const examples = useExamples(entries);
  return cached(exampleCache, entries, () => indexExamples(examples, (word) => lookup(word).entries));
}
