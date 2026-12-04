import { Blockquote, Callout, H4, Icon, IconSize } from "@blueprintjs/core";
import { Fragment, ReactNode } from "react";

import { DescentLink } from "../apiTypes";
import { useData, useSite } from "../site/context";
import { WordLink } from "../site/display";
import { Descent, LANGUAGES } from "../site/languages";
import { ancestryOf, descendancyOf, descentLink, findAncestors, findDescendants } from "../site/lineage";
import { RelatedLanguage, useRelated } from "../site/related";
import { SectionTitle } from "../site/sections";
import { AnyEntry, Entry } from "../site/types";
import { derivedTerms, flattenDerivations, relatedLinkIndex, sharedRoots, useLinkIndex } from "../site/usages";
import { RichText } from "./richText";

interface Relative {
  readonly descent: Descent;
  readonly related: RelatedLanguage;
  readonly entry: AnyEntry;
  readonly link: DescentLink;
}

export function RelatedWord({ entry }: { entry: Pick<AnyEntry, "link" | "disp" | "meanings"> }) {
  const gloss = entry.meanings.map((m) => m.eng).join("; ");
  return <>
    <WordLink entry={entry} />
    {gloss && ` (“${gloss}”)`}
  </>;
}

function useRelatives(entry: Entry, side: "ancestor" | "descendant"): Relative[] {
  const { id } = useSite();
  const languages = useData().related;
  const found: Relative[] = [];
  for (const descent of side === "ancestor" ? ancestryOf(id) : descendancyOf(id)) {
    const related = languages.get(descent[side]);
    if (related == null) continue;
    if (side === "ancestor") {
      for (const ancestor of findAncestors(entry, related.entries, descent.descendant)) {
        const link = descentLink(ancestor.stored, descent.descendant);
        if (link) found.push({ descent, related, entry: ancestor, link });
      }
    } else {
      const link = descentLink(entry.stored, descent.descendant);
      if (!link) continue;
      for (const descendant of findDescendants(entry, related.entries, descent.descendant)) {
        found.push({ descent, related, entry: descendant, link });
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
      From {related.language.name} <RelatedWord entry={entry} />
      <Irregular descent={descent} link={link} />.
    </p>
    {etymologies.map((s) => <Blockquote key={s.hash}>
      <RichText text={s.content} on={entry.hash} language={related.id} />
    </Blockquote>)}
  </>;
}

export function Ancestry({ entry, heading }: { entry: Entry; heading?: ReactNode }) {
  const ancestors = useRelatives(entry, "ancestor");
  if (ancestors.length === 0) return null;
  return <>
    {heading}
    {ancestors.map((a) => <Ancestor key={relativeKey(a)} relative={a} />)}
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
        {d.related.language.name}: <RelatedWord entry={d.entry} />
        <Irregular descent={d.descent} link={d.link} />
      </li>)}
    </ul>
  </>;
}

export function InlineDescendants({ entry }: { entry: Entry }) {
  const descendants = useRelatives(entry, "descendant");
  return descendants.map((d) => <Fragment key={relativeKey(d)}>
    {" → "}
    {d.related.language.name} <RelatedWord entry={d.entry} />
  </Fragment>);
}

type RelatedGroup = readonly [related: RelatedLanguage, root: AnyEntry, members: readonly Entry[]];

function useRelatedGroups(entry: Entry): RelatedGroup[] {
  const { id } = useSite();
  const { entries, related: languages } = useData();
  const derived = flattenDerivations(derivedTerms(useLinkIndex(), id, entry));
  const groups: RelatedGroup[] = [];
  for (const descent of ancestryOf(id)) {
    const related = languages.get(descent.ancestor);
    if (related == null) continue;
    const index = relatedLinkIndex(related);
    for (const ancestor of findAncestors(entry, related.entries, descent.descendant)) {
      for (const { root, members } of sharedRoots(index, related.id, ancestor, related.entries)) {
        const words = new Map(
          members.flatMap((m) => findDescendants(m, entries, descent.descendant)).map((w) => [w.hash, w] as const),
        );
        words.delete(entry.hash);
        for (const d of derived) words.delete(d.hash);
        if (words.size > 0) groups.push([related, root, [...words.values()]]);
      }
    }
  }
  return groups;
}

export function RelatedTerms({ entry }: { entry: Entry }) {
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
      {related.language.name} <RelatedWord entry={entry} /> is already linked, so the new word won't be linked.
    </Callout>;
  }
  return <span>
    Links from {related.language.name} <RelatedWord entry={entry} />
  </span>;
}

export function PendingLinks({ links }: { links: readonly PendingLink[] }) {
  return links.map((link) => <PendingLinkLine key={`${link.descent.ancestor}/${link.hash}`} link={link} />);
}
