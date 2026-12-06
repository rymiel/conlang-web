import { Blockquote, Callout, H4, Icon, IconSize } from "@blueprintjs/core";
import { Fragment, ReactNode } from "react";
import { Link } from "react-router-dom";

import { DescentLink } from "../apiTypes";
import { KeyValue, shortPartName } from "../config";
import { useData, useSite } from "../site/context";
import { conversionsOf, useConversions } from "../site/conversions";
import { WordLink } from "../site/display";
import { Descent, LanguageInfo, LANGUAGES } from "../site/languages";
import { ancestryOf, descendancyOf, descentLink, findAncestors, findDescendants } from "../site/lineage";
import { RelatedLanguage, useRelated } from "../site/related";
import { SectionTitle } from "../site/sections";
import { AnyEntry, Entry } from "../site/types";
import { derivedTerms, flattenDerivations, relatedLinkIndex, sharedRoots, useLinkIndex } from "../site/usages";
import { uri } from "../util";
import { RichText } from "./richText";

interface Relative {
  readonly descent: Descent;
  readonly related: RelatedLanguage;
  readonly entry: AnyEntry;
  /** The entry's group, when it's a descendant's root. */
  readonly group: readonly AnyEntry[];
  readonly link: DescentLink;
}

type ShownWord = Pick<AnyEntry, "link" | "lemma" | "meanings" | "part">;

function glossOf(entry: Pick<AnyEntry, "meanings">): string {
  return entry.meanings.map((m) => m.eng).join("; ");
}

export function RelatedWord({
  entry,
  language,
}: {
  entry: Pick<AnyEntry, "link" | "lemma" | "meanings">;
  language?: LanguageInfo;
}) {
  const gloss = glossOf(entry);
  return <>
    <WordLink entry={entry} language={language} />
    {gloss && ` (“${gloss}”)`}
  </>;
}

/** Another language's word after the language's name, with its meanings. */
export function NamedWord({
  entry,
  language,
}: {
  entry: Pick<AnyEntry, "link" | "lemma" | "meanings">;
  language: LanguageInfo;
}) {
  return <>
    {language.name} <RelatedWord entry={entry} language={language} />
  </>;
}

/** A word with its group's meanings, each after its part when the group has several entries. */
function GroupWord({ group, parts }: { group: readonly ShownWord[]; parts: KeyValue }) {
  if (group.length === 1) return <RelatedWord entry={group[0]} />;
  const glosses = group.map((e) => `${shortPartName(parts, e.part).toLowerCase()} “${glossOf(e)}”`);
  return <>
    <WordLink entry={group[0]} /> ({glosses.join("; ")})
  </>;
}

/**
 * The entry's relatives in each neighbour: the ancestor words linked to any entry of its group, or the roots of the
 * descendant words it's linked to.
 */
function useRelatives(entry: Entry, side: "ancestor" | "descendant"): Relative[] {
  const { id } = useSite();
  const languages = useData().related;
  const group = useConversions().group(entry);
  const found: Relative[] = [];
  for (const descent of side === "ancestor" ? ancestryOf(id) : descendancyOf(id)) {
    const related = languages.get(descent[side]);
    if (related == null) continue;
    if (side === "ancestor") {
      for (const ancestor of group.flatMap((e) => findAncestors(e, related.entries, descent.descendant))) {
        const link = descentLink(ancestor.stored, descent.descendant);
        if (link) found.push({ descent, related, entry: ancestor, group: [ancestor], link });
      }
    } else {
      const link = descentLink(entry.stored, descent.descendant);
      if (!link) continue;
      const conversions = conversionsOf(related.entries);
      for (const descendant of findDescendants(entry, related.entries, descent.descendant)) {
        const root = conversions.root(descendant);
        found.push({ descent, related, entry: root, group: conversions.group(root), link });
      }
    }
  }
  return found;
}

function relativeKey({ related, entry }: Relative): string {
  return `${related.id}/${entry.hash}`;
}

/** Notes an irregular link, with the form the sound changes give. */
function Irregular({ descent, link }: { descent: Descent; link: DescentLink }) {
  if (link.expected === undefined) return null;
  return <>
    {" "}
    (irregular, expected <i lang={LANGUAGES[descent.descendant].tag}>{link.expected}</i>)
  </>;
}

function Ancestor({ relative: { descent, related, entry, link } }: { relative: Relative }) {
  const etymologies = entry.sections.filter((s) => s.title === SectionTitle.ETYMOLOGY);
  return <>
    <p>
      From <NamedWord entry={entry} language={related.language} />
      <Irregular descent={descent} link={link} />.
    </p>
    {etymologies.map((s) => <Blockquote key={s.hash}>
      <RichText text={s.content} on={entry.hash} language={related.id} />
    </Blockquote>)}
  </>;
}

function Ancestry({ entry, heading }: { entry: Entry; heading?: ReactNode }) {
  const ancestors = useRelatives(entry, "ancestor");
  if (ancestors.length === 0) return null;
  return <>
    {heading}
    {ancestors.map((a) => <Ancestor key={relativeKey(a)} relative={a} />)}
  </>;
}

/**
 * Where the entry comes from, at the top of its Etymology: the entry it was converted from, or for a group's root,
 * the ancestors of the whole group.
 */
export function Origin({ entry, heading }: { entry: Entry; heading?: ReactNode }) {
  const { config } = useData();
  const parent = useConversions().parent(entry);
  if (parent === undefined) return <Ancestry entry={entry} heading={heading} />;
  return <>
    {heading}
    <p>
      From the <Link to={uri`#${parent.anchor}`}>{shortPartName(config.parts, parent.part).toLowerCase()}</Link>.
    </p>
  </>;
}

export function Descendants({ entry }: { entry: Entry }) {
  const descendants = useRelatives(entry, "descendant");
  if (descendants.length === 0) return null;
  return <>
    <H4>
      Descendants <Icon icon="diagram-tree" size={IconSize.LARGE} />
    </H4>
    <ul>
      {descendants.map((d) => <li key={relativeKey(d)}>
        {d.related.language.name}: <GroupWord group={d.group} parts={d.related.config.parts} />
        <Irregular descent={d.descent} link={d.link} />
      </li>)}
    </ul>
  </>;
}

export function InlineDescendants({ entry }: { entry: Entry }) {
  const descendants = useRelatives(entry, "descendant");
  return descendants.map((d) => <Fragment key={relativeKey(d)}>
    {" → "}
    {d.related.language.name} <GroupWord group={d.group} parts={d.related.config.parts} />
  </Fragment>);
}

type RelatedGroup = readonly [related: RelatedLanguage, root: AnyEntry, words: readonly Entry[]];

/** For a group's root: the other words from its ancestors' roots, left out those the group's Derived terms list. */
function useRelatedGroups(entry: Entry): RelatedGroup[] {
  const { id } = useSite();
  const { entries, related: languages } = useData();
  const conversions = useConversions();
  const linkIndex = useLinkIndex();
  if (conversions.root(entry) !== entry) return [];
  const group = conversions.group(entry);
  const left = new Set(group.flatMap((e) => [e, ...flattenDerivations(derivedTerms(linkIndex, id, e))]));
  const groups: RelatedGroup[] = [];
  for (const descent of ancestryOf(id)) {
    const related = languages.get(descent.ancestor);
    if (related == null) continue;
    const index = relatedLinkIndex(related);
    for (const ancestor of group.flatMap((e) => findAncestors(e, related.entries, descent.descendant))) {
      for (const { root, members } of sharedRoots(index, related.id, ancestor, related.entries)) {
        const words = new Set(
          members.flatMap((m) => findDescendants(m, entries, descent.descendant)).map((w) => conversions.root(w)),
        );
        for (const w of left) words.delete(w);
        if (words.size > 0) groups.push([related, root, [...words]]);
      }
    }
  }
  return groups;
}

export function RelatedTerms({ entry }: { entry: Entry }) {
  const { config } = useData();
  const conversions = useConversions();
  const groups = useRelatedGroups(entry);
  if (groups.length === 0) return null;
  return <>
    <H4>
      Related terms <Icon icon="many-to-many" size={IconSize.LARGE} />
    </H4>
    <ul>
      {groups.map(([related, root, words]) => <li key={`${related.id}/${root.hash}`}>
        From <NamedWord entry={root} language={related.language} />
        <ul>
          {words.map((w) => <li key={w.hash}>
            <GroupWord group={conversions.group(w)} parts={config.parts} />
          </li>)}
        </ul>
      </li>)}
    </ul>
  </>;
}

export interface PendingLink {
  readonly descent: Descent;
  readonly hash: string;
}

function PendingLinkLine({ link }: { link: PendingLink }) {
  const related = useRelated(link.descent.ancestor);
  if (related === null) return null;
  const entry = related.entries.find((e) => e.hash === link.hash);
  if (entry === undefined) {
    return <Callout intent="danger" compact>
      {related.language.name} has no word {link.hash}, so the new word won't be linked.
    </Callout>;
  }
  if (descentLink(entry.stored, link.descent.descendant) !== undefined) {
    return <Callout intent="warning" compact>
      <NamedWord entry={entry} language={related.language} /> is already linked, so the new word won't be linked.
    </Callout>;
  }
  return <span>
    Links from <NamedWord entry={entry} language={related.language} />
  </span>;
}

export function PendingLinks({ links }: { links: readonly PendingLink[] }) {
  return links.map((link) => <PendingLinkLine key={`${link.descent.ancestor}/${link.hash}`} link={link} />);
}
