import { AnyApiWord, DescentLink } from "../apiTypes";
import { cached } from "../util";
import { useData, useSite } from "./context";
import { useConversions, type Conversions } from "./conversions";
import { DESCENT, Descent, LanguageId, LANGUAGES } from "./languages";
import { type SearchKeyword } from "./search";
import { AnyEntry, Entry, EntryStatus } from "./types";

type LinkedWord = Pick<AnyEntry, "hash" | "stored">;

export function ancestryOf(id: LanguageId, descent: readonly Descent[] = DESCENT): readonly Descent[] {
  return descent.filter((d) => d.descendant === id);
}

export function descendancyOf(id: LanguageId, descent: readonly Descent[] = DESCENT): readonly Descent[] {
  return descent.filter((d) => d.ancestor === id);
}

/** A word's link to its word in `descendant`: the link, `null` for none, or `undefined` for unknown. */
export function descentLink(word: AnyApiWord, descendant: LanguageId): DescentLink | null | undefined {
  return word.descendants?.[descendant];
}

export type DescentState = "linked" | "irregular" | "none" | "unknown";

export function descentState(word: AnyApiWord, descendant: LanguageId): DescentState {
  const link = descentLink(word, descendant);
  if (link === undefined) return "unknown";
  if (link === null) return "none";
  return link.expected === undefined ? "linked" : "irregular";
}

/** The status icon of a word's link to its word in `descendant`. */
export function descentStatus(word: AnyApiWord, descendant: LanguageId): EntryStatus {
  const name = LANGUAGES[descendant].name;
  switch (descentState(word, descendant)) {
    case "linked":
      return { icon: "link", intent: "success", title: `linked to ${name} word`, label: `Linked to ${name} word` };
    case "irregular":
      return {
        icon: "flow-branch",
        intent: "primary",
        title: `irregularly linked to ${name} word`,
        label: `Linked to ${name} word, irregularly`,
      };
    case "none":
      return { icon: "unlink", intent: "warning", title: `no ${name} descendant`, label: `No ${name} descendant` };
    case "unknown":
      return {
        icon: "help",
        intent: "danger",
        title: `unknown ${name} descendant`,
        label: `${name} descendant unknown`,
      };
  }
}

/** The search keyword named after `descendant`, such as `fengrim:irregular`. */
export function descentKeyword<E extends { stored: AnyApiWord }>(descendant: LanguageId): SearchKeyword<E> {
  const is =
    (...states: DescentState[]) =>
    (e: E) =>
      states.includes(descentState(e.stored, descendant));
  return {
    names: [descendant],
    kind: "value",
    description: `The ${LANGUAGES[descendant].name} word: linked (including irregular), irregular, none or unknown.`,
    values: {
      linked: is("linked", "irregular"),
      irregular: is("irregular"),
      none: is("none"),
      unknown: is("unknown"),
    },
  };
}

/**
 * How a link compares with the sound changes' prediction: `regular` and `irregular` agree with it, `mismatch` is a
 * regular link that doesn't, `outdated` an irregular mark the sound changes now give the lemma for, and `moved` an
 * irregular mark whose prediction changed since.
 */
export type DescentCheck = "regular" | "mismatch" | "irregular" | "outdated" | "moved";

export function comparableForm(form: string): string {
  return form.replaceAll("-", "");
}

export function checkDescent(link: DescentLink, predicted: string, lemma: string): DescentCheck {
  const prediction = comparableForm(predicted);
  const actual = comparableForm(lemma);
  if (link.expected === undefined) return prediction === actual ? "regular" : "mismatch";
  if (prediction === actual) return "outdated";
  return prediction === link.expected ? "irregular" : "moved";
}

/** The ancestor words linked to `entry`, which is a word of `descendant`. */
export function findAncestors<T extends LinkedWord>(
  entry: Pick<LinkedWord, "hash">,
  ancestors: readonly T[],
  descendant: LanguageId,
): T[] {
  return ancestors.filter((a) => descentLink(a.stored, descendant)?.word === entry.hash);
}

/** The words of `descendant` that `entry` is linked to. */
export function findDescendants<T extends LinkedWord>(
  entry: LinkedWord,
  descendants: readonly T[],
  descendant: LanguageId,
): T[] {
  const link = descentLink(entry.stored, descendant);
  return link ? descendants.filter((d) => d.hash === link.word) : [];
}

/** The hashes of `id`'s words that an ancestor word links to. */
export function ancestorLinks(
  id: LanguageId,
  related: ReadonlyMap<LanguageId, { readonly entries: readonly { readonly stored: AnyApiWord }[] } | null>,
  descent: readonly Descent[] = DESCENT,
): Set<string> {
  const linked = new Set<string>();
  for (const { ancestor, descendant } of ancestryOf(id, descent)) {
    for (const a of related.get(ancestor)?.entries ?? []) {
      const link = descentLink(a.stored, descendant);
      if (link) linked.add(link.word);
    }
  }
  return linked;
}

/**
 * A conversion group's inheritance: `linked` when an ancestor links any of its entries, `notInherited` when its root,
 * the first entry, is marked so. Both at once is a contradiction.
 */
export interface Inheritance {
  readonly linked: boolean;
  readonly notInherited: boolean;
}

export function inheritance(group: readonly LinkedWord[], linked: ReadonlySet<string>): Inheritance {
  return {
    linked: group.some((e) => linked.has(e.hash)),
    notInherited: group[0]?.stored.inherited === false,
  };
}

/**
 * Whether the word page generates an Etymology for the entry (`Origin`): "From the <part>." for a converted entry, or
 * the ancestors of a root whose group an ancestor links.
 */
export function hasOrigin<E extends AnyEntry>(
  entry: E,
  conversions: Pick<Conversions<E>, "parent" | "group">,
  linked: ReadonlySet<string>,
): boolean {
  if (conversions.parent(entry) !== undefined) return true;
  const group = conversions.group(entry);
  return group[0] === entry && inheritance(group, linked).linked;
}

// Every data load, the site's own or a related language's, makes a new `related` map, so it keys both.
const linkedCache = new WeakMap<object, ReadonlySet<string>>();
const originCache = new WeakMap<object, (entry: Entry) => boolean>();

/** `ancestorLinks` for the site, built once per data load. */
export function useAncestorLinks(): ReadonlySet<string> {
  const { id } = useSite();
  const { related } = useData();
  return cached(linkedCache, related, () => ancestorLinks(id, related));
}

/** `hasOrigin` for the site's entries, the same function for a whole data load. */
export function useHasOrigin(): (entry: Entry) => boolean {
  const { related } = useData();
  const conversions = useConversions();
  const linked = useAncestorLinks();
  return cached(originCache, related, () => (entry) => hasOrigin(entry, conversions, linked));
}

/** The `inherited:` search keyword; a contradiction matches both `yes` and `no`. */
export function inheritedKeyword<E>(of: (entry: E) => Inheritance): SearchKeyword<E> {
  return {
    names: ["inherited"],
    kind: "value",
    description: "Inheritance from an ancestor word: yes (linked), no (marked not inherited) or unknown.",
    values: {
      yes: (e) => of(e).linked,
      no: (e) => of(e).notInherited,
      unknown: (e) => {
        const { linked, notInherited } = of(e);
        return !linked && !notInherited;
      },
    },
  };
}
