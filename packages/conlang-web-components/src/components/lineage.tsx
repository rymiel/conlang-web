import { Blockquote, Callout, H4, Icon, IconSize } from "@blueprintjs/core";
import { ReactNode, Suspense, use } from "react";

import { useSite } from "../site/context";
import { Descent, LanguageId } from "../site/languages";
import { ancestryOf, descendancyOf, findAncestors, findDescendants, linkOf } from "../site/lineage";
import { loadRelated, RelatedEntry, RelatedLanguage } from "../site/related";
import { SectionTitle } from "../site/sections";
import { FullEntry } from "../site/types";
import { RichText } from "./richText";

type Relative = readonly [related: RelatedLanguage, entry: RelatedEntry];

function RelatedWord({ entry }: { entry: RelatedEntry }) {
  const gloss = entry.meanings.map((m) => m.eng).join("; ");
  return <>
    <a href={entry.link}>
      <i>{entry.disp}</i>
    </a>
    {gloss && ` (“${gloss}”)`}
  </>;
}

function useRelatives(
  entry: FullEntry,
  relations: (id: LanguageId) => readonly Descent[],
  side: "ancestor" | "descendant",
): Relative[] {
  const { id } = useSite();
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

export interface PendingLink {
  readonly descent: Descent;
  readonly hash: string;
}

function PendingLinkLine({ link }: { link: PendingLink }) {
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
