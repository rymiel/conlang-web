import { Intent } from "@blueprintjs/core";

import { DescentLink } from "../apiTypes";
import { conversionsOf } from "./conversions";
import { LanguageId } from "./languages";
import { checkDescent, descentLink } from "./lineage";
import { AnyEntry } from "./types";

export type Problem<A, D> =
  | { readonly kind: "missing"; readonly word: string }
  | { readonly kind: "mismatch" }
  | { readonly kind: "outdated" }
  | { readonly kind: "moved"; readonly expected: string }
  | { readonly kind: "not root"; readonly linked: D; readonly root: D }
  | { readonly kind: "shared"; readonly others: readonly A[] }
  | { readonly kind: "not inherited" };

export interface AncestorRow<A, D> {
  readonly kind: "ancestor";
  readonly ancestor: A;
  readonly link: DescentLink | null | undefined;
  /** The prediction, with hyphens: `checkDescent` ignores them. */
  readonly prediction: string;
  /** The root of the linked word's group, then the rest of the group; empty when there's no linked word. */
  readonly group: readonly D[];
  readonly problems: readonly Problem<A, D>[];
}

export interface DescendantRow<D> {
  readonly kind: "descendant";
  /** A root no ancestor word links, then the rest of its group. */
  readonly group: readonly D[];
}

export type CorrespondenceRow<A, D> = AncestorRow<A, D> | DescendantRow<D>;

/**
 * Every ancestor word, and every descendant root no ancestor word links, leaving out obsolete words. Links from
 * obsolete ancestor words still count.
 */
export function correspondenceRows<A extends AnyEntry, D extends AnyEntry>(
  ancestors: readonly A[],
  descendants: readonly D[],
  descendant: LanguageId,
  predict: (lemma: string) => string,
): CorrespondenceRow<A, D>[] {
  const conversions = conversionsOf(descendants);
  const byHash = new Map(descendants.map((d) => [d.hash, d]));
  const linkedTo = (a: A) => byHash.get(descentLink(a.stored, descendant)?.word ?? "");
  const linkers = new Map<D, A[]>();
  for (const a of ancestors) {
    const linked = linkedTo(a);
    if (linked === undefined) continue;
    const root = conversions.root(linked);
    linkers.set(root, [...(linkers.get(root) ?? []), a]);
  }

  const rows: CorrespondenceRow<A, D>[] = ancestors
    .filter((a) => !a.obsolete)
    .map((a) => {
      const link = descentLink(a.stored, descendant);
      const prediction = predict(a.lemma);
      const problems: Problem<A, D>[] = [];
      const linked = linkedTo(a);
      if (!link) return { kind: "ancestor", ancestor: a, link, prediction, group: [], problems };
      if (linked === undefined) {
        problems.push({ kind: "missing", word: link.word });
        return { kind: "ancestor", ancestor: a, link, prediction, group: [], problems };
      }
      const check = checkDescent(link, prediction, linked.lemma);
      if (check === "mismatch" || check === "outdated") problems.push({ kind: check });
      if (check === "moved") problems.push({ kind: "moved", expected: link.expected! });
      const root = conversions.root(linked);
      if (root !== linked) problems.push({ kind: "not root", linked, root });
      const others = linkers.get(root)!.filter((o) => o !== a);
      if (others.length > 0) problems.push({ kind: "shared", others });
      if (root.stored.inherited === false) problems.push({ kind: "not inherited" });
      return { kind: "ancestor", ancestor: a, link, prediction, group: conversions.group(root), problems };
    });

  for (const d of descendants) {
    if (d.obsolete || conversions.root(d) !== d || linkers.has(d)) continue;
    rows.push({ kind: "descendant", group: conversions.group(d) });
  }
  return rows;
}

export type CorrespondenceTab =
  "attention" | "unknown" | "unlinked" | "irregular" | "regular" | "none" | "not-inherited";

/** Each tab is its own filter, so a row can be in several. */
export const CORRESPONDENCE_TABS: readonly {
  readonly id: CorrespondenceTab;
  readonly title: string;
  readonly intent: Intent;
  readonly test: (row: CorrespondenceRow<AnyEntry, AnyEntry>) => boolean;
}[] = [
  {
    id: "attention",
    title: "Needs attention",
    intent: "danger",
    test: (r) => r.kind === "ancestor" && r.problems.length > 0,
  },
  { id: "unknown", title: "Unknown", intent: "warning", test: (r) => r.kind === "ancestor" && r.link === undefined },
  {
    id: "unlinked",
    title: "Unlinked",
    intent: "warning",
    test: (r) => r.kind === "descendant" && r.group[0].stored.inherited !== false,
  },
  {
    id: "irregular",
    title: "Irregular",
    intent: "success",
    test: (r) => r.kind === "ancestor" && r.link?.expected !== undefined,
  },
  {
    id: "regular",
    title: "Regular",
    intent: "success",
    test: (r) => r.kind === "ancestor" && !!r.link && r.link.expected === undefined,
  },
  { id: "none", title: "None", intent: "success", test: (r) => r.kind === "ancestor" && r.link === null },
  {
    id: "not-inherited",
    title: "Not inherited",
    intent: "success",
    test: (r) => r.kind === "descendant" && r.group[0].stored.inherited === false,
  },
];
