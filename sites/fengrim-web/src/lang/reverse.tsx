import { Tag } from "@blueprintjs/core";
import { FullEntry, ReverseLookup, ReverseResult } from "@rymiel/conlang-web-components";
import { useMemo } from "react";
import { Link } from "react-router-dom";

import { WordClass } from "./wordClass";

interface Affix {
  readonly entry: FullEntry;
  readonly isSuffix: boolean;
  readonly isPrefix: boolean;
  readonly applies: WordClass | undefined;
  readonly raw: string;
}

const AFFIX_PARTS = {
  noun: WordClass.Noun,
  verb: WordClass.Verb,
  adjective: WordClass.Adjective,
} as const;

function useAffixes(entries: readonly FullEntry[]): readonly Affix[] {
  return useMemo(
    () =>
      entries
        .filter((i) => i.part === "affix")
        .map((entry) => {
          const isSuffix = entry.lemma.startsWith("-");
          const isPrefix = entry.lemma.endsWith("-");
          // noun+verb affixes?
          const applies = Object.entries(AFFIX_PARTS).find(([prefix]) =>
            entry.meanings.some((i) => i.prefix === prefix),
          )?.[1];
          const raw = isSuffix ? entry.lemma.slice(1) : isPrefix ? entry.lemma.slice(0, -1) : entry.lemma;
          return { entry, isSuffix, isPrefix, applies, raw };
        }),
    [entries],
  );
}

interface TerminalNode {
  readonly entry: FullEntry;
}

interface AffixNode {
  readonly original: string;
  readonly cut: string;
  readonly affix: Affix;
  readonly children: readonly LookupNode[];
}

type LookupNode = TerminalNode | AffixNode;

function makeLookup(
  entries: readonly FullEntry[],
  affixes: readonly Affix[],
): (query: string) => readonly LookupNode[] {
  const terminalLookup = (q: string, { only }: { only?: WordClass } = {}): TerminalNode[] =>
    entries.filter((i) => i.lemma === q && (only === undefined || i.wordClass === only)).map((e) => ({ entry: e }));

  const affixLookup = (q: string, { only }: { only?: WordClass } = {}): AffixNode[] => {
    const nodes: AffixNode[] = [];

    for (const affix of affixes) {
      if (affix.isSuffix && q.endsWith(affix.raw) && (only === undefined || affix.applies === only)) {
        const cut = q.slice(0, -affix.raw.length);
        const children = lookup(cut, { only: affix.applies });
        if (children.length > 0) {
          nodes.push({ original: q, cut, affix, children });
        }
      }
      // TODO: prefixes
    }

    return nodes;
  };

  const lookup = (q: string, flags: { only?: WordClass } = {}): LookupNode[] => {
    return [...terminalLookup(q, flags), ...affixLookup(q, flags)];
  };

  return (query: string) => lookup(query);
}

function TerminalTreeNode({ node: { entry } }: { node: TerminalNode }) {
  const meaning = entry.meanings.map((m) => m.eng).join("; ");
  const tag = entry.obsolete && <Tag intent="danger">obsolete</Tag>;
  return <>
    <Link to={entry.link}>
      <i>{entry.disp}</i>
    </Link>
    : {tag} ({entry.part}) "{meaning}"
  </>;
}

function AffixTreeNode({ node: { original, cut, affix, children } }: { node: AffixNode }) {
  const meaning = affix.entry.meanings[0].eng;
  const affixed = affix.isSuffix ? "suffixed" : affix.isPrefix ? "prefixed" : "affixed";

  return <>
    <i>{original}</i>: <Link to={affix.entry.link}>{meaning}</Link> {affixed} form of <i>{cut}</i>
    <ul>{children.map((i, j) => <TreeNode key={j} node={i} />)}</ul>
  </>;
}

function TreeNode({ node }: { node: LookupNode }) {
  return "children" in node ? <AffixTreeNode node={node} /> : <TerminalTreeNode node={node} />;
}

function usedTreeEntries(node: LookupNode): FullEntry[] {
  if ("children" in node) {
    return [node.affix.entry, ...node.children.flatMap(usedTreeEntries)];
  } else {
    return [node.entry];
  }
}

function calculateFormsCount(entries: readonly FullEntry[], affixes: readonly Affix[]) {
  let nouns = 0;
  let verbs = 0;
  let adjs = 0;
  for (const e of entries) {
    if (e.wordClass === WordClass.Noun) {
      nouns++;
    } else if (e.wordClass === WordClass.Verb) {
      verbs++;
    } else if (e.wordClass === WordClass.Adjective) {
      adjs++;
    }
  }

  let nounAffixes = 0;
  let verbAffixes = 0;
  let adjAffixes = 0;
  for (const a of affixes) {
    if (a.applies === WordClass.Noun) {
      nounAffixes++;
    } else if (a.applies === WordClass.Verb) {
      verbAffixes++;
    } else if (a.applies === WordClass.Adjective) {
      adjAffixes++;
    }
  }

  // Not estimating stacked affixes (too much work), so it's definitely an underestimate
  const estimate = entries.length + nouns * nounAffixes + verbs * verbAffixes + adjs * adjAffixes;
  return `${entries.length} lemmas, ${estimate}+ forms estimated`;
}

export function useReverseLookup(entries: readonly FullEntry[]): ReverseLookup {
  const affixes = useAffixes(entries);
  const lookup = useMemo(() => {
    const tree = makeLookup(entries, affixes);
    return (query: string): ReverseResult => {
      const result = tree(query);
      const items = result.map((node, i) => <TreeNode key={`t${i}`} node={node} />);
      const found = result.flatMap(usedTreeEntries);
      return { items, entries: found };
    };
  }, [entries, affixes]);

  return { formsCount: calculateFormsCount(entries, affixes), lookup };
}
