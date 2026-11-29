import { Blockquote, Callout, H4, Icon, IconSize } from "@blueprintjs/core";
import { Fragment, ReactNode, Suspense, use } from "react";
import { Link } from "react-router-dom";

import { useData, useRelated, useSite } from "../site/context";
import { Descent, LanguageId } from "../site/languages";
import { ancestryOf, descendancyOf, findAncestors, findDescendants, linkOf } from "../site/lineage";
import { RelatedEntry, RelatedLanguage } from "../site/related";
import { SectionTitle } from "../site/sections";
import { FullEntry } from "../site/types";
import { relatedLinkIndex, sharedRoots } from "../site/usages";
import { RichText } from "./richText";

type Relative = readonly [related: RelatedLanguage, entry: RelatedEntry];

export function RelatedWord({ entry }: { entry: Pick<RelatedEntry, "link" | "disp" | "meanings"> }) {
  const gloss = entry.meanings.map((m) => m.eng).join("; ");
  const text = <i>{entry.disp}</i>;
  return <>
    {entry.link.startsWith("/") ? <Link to={entry.link}>{text}</Link> : <a href={entry.link}>{text}</a>}
    {gloss && ` (“${gloss}”)`}
  </>;
}

function useRelatives(
  entry: FullEntry,
  relations: (id: LanguageId) => readonly Descent[],
  side: "ancestor" | "descendant",
): Relative[] {
  const { id } = useSite();
  const loadRelated = useRelated();
  const found: Relative[] = [];
  for (const descent of relations(id)) {
    const related = use(loadRelated(descent[side]));
    if (related === null) continue;
    const find = side === "ancestor" ? findAncestors : findDescendants;
    for (const relative of find(entry, related.entries, descent.field)) {
      found.push([related, relative]);
    }
  }
  return found;
}

function Ancestor({ related, entry }: { related: RelatedLanguage; entry: RelatedEntry }) {
  const etymologies = entry.sections.filter((s) => s.title === SectionTitle.ETYMOLOGY);
  return <>
    <p>
      From {related.language.name} <RelatedWord entry={entry} />.
    </p>
    {etymologies.map((s) => <Blockquote key={s.hash}>
      <RichText text={s.content} on={entry.hash} language={related.id} />
    </Blockquote>)}
  </>;
}

function Ancestors({ entry, heading }: { entry: FullEntry; heading?: ReactNode }) {
  const ancestors = useRelatives(entry, ancestryOf, "ancestor");
  if (ancestors.length === 0) return null;
  return <>
    {heading}
    {ancestors.map(([related, a]) => <Ancestor key={`${related.id}/${a.hash}`} related={related} entry={a} />)}
  </>;
}

export function Ancestry({ entry, heading }: { entry: FullEntry; heading?: ReactNode }) {
  return <Suspense fallback={null}>
    <Ancestors entry={entry} heading={heading} />
  </Suspense>;
}

function DescendantList({ entry }: { entry: FullEntry }) {
  const descendants = useRelatives(entry, descendancyOf, "descendant");
  if (descendants.length === 0) return null;
  return <>
    <H4>
      Descendants <Icon icon="diagram-tree" size={IconSize.LARGE} />
    </H4>
    <ul>
      {descendants.map(([related, d]) => <li key={`${related.id}/${d.hash}`}>
        {related.language.name}: <RelatedWord entry={d} />
      </li>)}
    </ul>
  </>;
}

export function Descendants({ entry }: { entry: FullEntry }) {
  return <Suspense fallback={null}>
    <DescendantList entry={entry} />
  </Suspense>;
}

function InlineDescendantList({ entry }: { entry: FullEntry }) {
  const descendants = useRelatives(entry, descendancyOf, "descendant");
  return descendants.map(([related, d]) => <Fragment key={`${related.id}/${d.hash}`}>
    {" → "}
    {related.language.name} <RelatedWord entry={d} />
  </Fragment>);
}

export function InlineDescendants({ entry }: { entry: FullEntry }) {
  return <Suspense fallback={null}>
    <InlineDescendantList entry={entry} />
  </Suspense>;
}

type RelatedGroup = readonly [related: RelatedLanguage, root: RelatedEntry, members: readonly FullEntry[]];

function useRelatedGroups(entry: FullEntry): RelatedGroup[] {
  const { id } = useSite();
  const { entries } = useData();
  const loadRelated = useRelated();
  const groups: RelatedGroup[] = [];
  for (const descent of ancestryOf(id)) {
    const related = use(loadRelated(descent.ancestor));
    if (related === null) continue;
    const index = relatedLinkIndex(related);
    for (const ancestor of findAncestors(entry, related.entries, descent.field)) {
      for (const { root, members } of sharedRoots(index, related.id, ancestor, related.entries)) {
        const words = new Map(
          members.flatMap((m) => findDescendants(m, entries, descent.field)).map((w) => [w.hash, w] as const),
        );
        words.delete(entry.hash);
        if (words.size > 0) groups.push([related, root, [...words.values()]]);
      }
    }
  }
  return groups;
}

function RelatedTermList({ entry }: { entry: FullEntry }) {
  const groups = useRelatedGroups(entry);
  if (groups.length === 0) return null;
  return <>
    <H4>
      Related terms <Icon icon="many-to-many" size={IconSize.LARGE} />
    </H4>
    <ul>
      {groups.map(([related, root, words]) => <li key={`${related.id}/${root.hash}`}>
        From {related.language.name} <RelatedWord entry={root} />
        <ul>
          {words.map((w) => <li key={w.hash}>
            <RelatedWord entry={w} />
          </li>)}
        </ul>
      </li>)}
    </ul>
  </>;
}

export function RelatedTerms({ entry }: { entry: FullEntry }) {
  return <Suspense fallback={null}>
    <RelatedTermList entry={entry} />
  </Suspense>;
}

export interface PendingLink {
  readonly descent: Descent;
  readonly hash: string;
}

function PendingLinkLine({ link }: { link: PendingLink }) {
  const loadRelated = useRelated();
  const related = use(loadRelated(link.descent.ancestor));
  if (related === null) return null;
  const entry = related.entries.find((e) => e.hash === link.hash);
  if (entry === undefined) {
    return <Callout intent="danger" compact>
      {related.language.name} has no word {link.hash}, so the new word won't be linked.
    </Callout>;
  }
  if (linkOf(entry.stored, link.descent.field) !== undefined) {
    return <Callout intent="warning" compact>
      {related.language.name} <RelatedWord entry={entry} /> is already linked, so the new word won't be linked.
    </Callout>;
  }
  return <span>
    Links from {related.language.name} <RelatedWord entry={entry} />
  </span>;
}

export function PendingLinks({ links }: { links: readonly PendingLink[] }) {
  return links.map((link) => <Suspense key={`${link.descent.ancestor}/${link.hash}`} fallback={null}>
    <PendingLinkLine link={link} />
  </Suspense>);
}
