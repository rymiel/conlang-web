import { ApiSection } from "../apiTypes";
import { lemmaWords, NULL_SIGN, OPENING_PUNCTUATION, PUNCTUATION } from "../lang/word";
import { cached } from "../util";
import { useData, useSite } from "./context";
import { parseWordLinks } from "./links";
import { type RelatedLanguage } from "./related";
import { allSections, SectionTitle } from "./sections";
import { Example, examplesOf } from "./translations";
import { AnyEntry, Entry } from "./types";

export interface Mention<E extends AnyEntry = Entry> {
  readonly entry: E;
  readonly meaning: number | undefined;
  readonly section: ApiSection;
}

export interface LinkIndex<E extends AnyEntry = Entry> {
  readonly sections: ReadonlyMap<string, readonly Mention<E>[]>;
  readonly docs: ReadonlySet<string>;
}

export interface Derivation<E extends AnyEntry = Entry> {
  readonly entry: E;
  readonly children: readonly Derivation<E>[];
}

export interface RootGroup<E extends AnyEntry = Entry> {
  readonly root: E;
  readonly members: readonly E[];
}

export interface ExampleUsage {
  readonly entry: Entry;
  readonly nth: number;
  readonly section: ApiSection;
  readonly segments: ReadonlySet<number>;
}

export type ExampleIndex = ReadonlyMap<string, readonly ExampleUsage[]>;

export interface ExampleToken {
  readonly segment: number;
  readonly words: readonly string[];
}

const UNINDEXED_SECTIONS: ReadonlySet<string> = new Set([SectionTitle.TRANSLATION, SectionTitle.COORDINATE]);
const SEGMENT_SEP = /([ =])/;
const PUNCTUATION_OR_NULL = new RegExp(`[${PUNCTUATION}${NULL_SIGN}]`, "g");
const LEADING_PUNCTUATION = new RegExp(`^[${OPENING_PUNCTUATION}]*`);
const INFIX = /<([^>]*)>/g;

/** The index key of a word, or of one of its meanings when given. */
export function linkKey(language: string, hash: string, meaning?: string): string {
  return meaning === undefined ? `${language}:${hash}` : `${language}:${hash}#${meaning}`;
}

function linkKeys(text: string, language: string): Set<string> {
  const keys = new Set<string>();
  for (const link of parseWordLinks(text)) {
    keys.add(linkKey(link.language ?? language, link.hash));
    if (link.meaning !== undefined) keys.add(linkKey(link.language ?? language, link.hash, link.meaning));
  }
  return keys;
}

export function indexLinks<E extends AnyEntry>(entries: readonly E[], docs: string, language: string): LinkIndex<E> {
  const sections = new Map<string, Mention<E>[]>();
  const add = (entry: E, meaning: number | undefined, section: ApiSection) => {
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

export function mentionsOf<E extends AnyEntry>(
  index: LinkIndex<E>,
  language: string,
  entry: Pick<AnyEntry, "hash">,
  meaning?: string,
): readonly Mention<E>[] {
  const mentions = index.sections.get(linkKey(language, entry.hash, meaning)) ?? [];
  return mentions.filter((m) => m.entry.hash !== entry.hash);
}

export function derivedTerms<E extends AnyEntry>(
  index: LinkIndex<E>,
  language: string,
  entry: Pick<AnyEntry, "hash">,
): Derivation<E>[] {
  const visit = (from: Pick<AnyEntry, "hash">, path: ReadonlySet<string>): Derivation<E>[] => {
    const seen = new Set<string>();
    const derived: Derivation<E>[] = [];
    for (const { entry, section } of mentionsOf(index, language, from)) {
      if (section.title !== SectionTitle.ETYMOLOGY || path.has(entry.hash) || seen.has(entry.hash)) continue;
      if (!sources(section, language).includes(from.hash)) continue;
      seen.add(entry.hash);
      derived.push({ entry, children: visit(entry, new Set([...path, entry.hash])) });
    }
    return derived;
  };
  return visit(entry, new Set([entry.hash]));
}

export function flattenDerivations<E extends AnyEntry>(tree: readonly Derivation<E>[]): E[] {
  const found = new Map<string, E>();
  const visit = (nodes: readonly Derivation<E>[]) => {
    for (const { entry, children } of nodes) {
      found.set(entry.hash, entry);
      visit(children);
    }
  };
  visit(tree);
  return [...found.values()];
}

/** The words an Etymology derives its word from: those on its first line. Later lines, such as an analogy, only mention words. */
function sources(section: ApiSection, language: string): string[] {
  return parseWordLinks(section.content.split("\n", 1)[0])
    .filter((link) => (link.language ?? language) === language)
    .map((link) => link.hash);
}

export function etymologyLinks(entry: AnyEntry, language: string): string[] {
  const hashes = allSections(entry)
    .filter((s) => s.title === SectionTitle.ETYMOLOGY)
    .flatMap((s) => sources(s, language))
    .filter((hash) => hash !== entry.hash);
  return [...new Set(hashes)];
}

export function sharedRoots<E extends AnyEntry>(
  index: LinkIndex<E>,
  language: string,
  entry: E,
  entries: readonly E[],
): RootGroup<E>[] {
  const byHash = new Map(entries.map((e) => [e.hash, e]));
  const roots = [entry, ...etymologyLinks(entry, language).flatMap((hash) => byHash.get(hash) ?? [])];
  return roots.map((root) => {
    const members = [root, ...flattenDerivations(derivedTerms(index, language, root))];
    return { root, members: members.filter((m) => m.hash !== entry.hash) };
  });
}

function wholeAndParts(token: string): string[] {
  const word = token.replaceAll("_", " ");
  const words = lemmaWords(word);
  return words.length > 1 ? [word, ...words] : [word];
}

export function exampleTokens(source: string): ExampleToken[] {
  return source.split(SEGMENT_SEP).flatMap((segment, i) => {
    if (i % 2 === 1) return [];
    const clean = segment.replaceAll("*", "").replaceAll("-", "").replace(PUNCTUATION_OR_NULL, "");
    const infixes = [...clean.matchAll(INFIX)].map((m) => m[1]);
    const words = [
      ...new Set([
        ...wholeAndParts(clean.replace(INFIX, "")),
        ...infixes,
        ...wholeAndParts(clean.replace(INFIX, "$1")),
      ]),
    ].filter((w) => w !== "");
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

export function indexExamples(examples: readonly Example[], lookup: (word: string) => readonly Entry[]): ExampleIndex {
  const cache = new Map<string, readonly Entry[]>();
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

const linkCache = new WeakMap<readonly Entry[], LinkIndex>();
const relatedLinkCache = new WeakMap<readonly AnyEntry[], LinkIndex<AnyEntry>>();
const exampleCache = new WeakMap<readonly Entry[], ExampleIndex>();

export function relatedLinkIndex(related: RelatedLanguage): LinkIndex<AnyEntry> {
  return cached(relatedLinkCache, related.entries, () => indexLinks(related.entries, related.config.docs, related.id));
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
  return cached(exampleCache, entries, () => indexExamples(examplesOf(entries), (word) => lookup(word).entries));
}
