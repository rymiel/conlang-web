import { H3, NonIdealState } from "@blueprintjs/core";
import { Link, Navigate, useParams } from "react-router-dom";

import { AnchorButton } from "../components/button";
import { Descendants, Origin, RelatedTerms } from "../components/lineage";
import { DerivedTerms } from "../components/usages";
import UserOnly from "../components/UserOnly";
import { HeaderLines, MeaningText, SectionContent, SectionHeading, WordPageHeader } from "../components/wordView";
import { partName, shortPartName } from "../config";
import { useData, useSite } from "../site/context";
import { groupedEntries, useConversions } from "../site/conversions";
import { StatusTags } from "../site/display";
import { sectionKind, SectionTitle } from "../site/sections";
import { sharesHeader } from "../site/transform";
import { Entry } from "../site/types";
import { uri, useHashTarget } from "../util";

const ETYMOLOGY_SECTION = sectionKind(SectionTitle.ETYMOLOGY)!;

function WordPageContent({
  entry,
  header,
  highlighted = false,
}: {
  entry: Entry;
  /** Show the header's lines under the part heading, when the lemma's entries can't share them. */
  header: boolean;
  highlighted?: boolean;
}) {
  const { config: lang } = useData();
  const { EntryContent } = useSite();
  const partHeader = partName(lang.parts, entry.part, entry.class);
  const etymology = entry.sections.find((s) => s.title === SectionTitle.ETYMOLOGY);

  return <>
    <H3 className={highlighted ? "word-meaning hash-target" : "word-meaning"} id={entry.anchor}>
      {partHeader}
      <UserOnly>
        <span className="edit-link">
          [ <Link to={uri`/edit/${entry.hash}`}>edit</Link> ]
        </span>
      </UserOnly>
    </H3>
    {header && <div>
      <HeaderLines entry={entry} />
    </div>}

    <StatusTags entry={entry} />
    <ol>
      {entry.meanings.map((m) => <li key={m.hash}>
        <MeaningText prefix={m.prefix} eng={m.eng} />
        {m.sections.length > 0 && <dl>
          {m.sections.map((s) => <dd key={s.hash}>
            <SectionContent entry={entry} section={s} />
          </dd>)}
        </dl>}
      </li>)}
    </ol>
    {etymology === undefined && <Origin entry={entry} heading={<SectionHeading kind={ETYMOLOGY_SECTION} />} />}
    {entry.sections.map((s) => <SectionContent key={s.hash} entry={entry} section={s} origin={s === etymology} />)}
    <DerivedTerms entry={entry} />
    <RelatedTerms entry={entry} />
    <Descendants entry={entry} />
    <EntryContent entry={entry} />
    <AnchorButton to={uri`/usages/${entry.hash}`} intent="primary" icon="search">
      Find usages
    </AnchorButton>
  </>;
}

export default function WordPage() {
  const { entries, config: lang } = useData();
  const { word, num } = useParams() as { word: string; num?: string };
  const target = useHashTarget();
  const conversions = useConversions();

  const stored = entries.filter((e) => e.lemma === word);

  if (stored.length === 0) {
    return <NonIdealState icon="error" title="Unknown word" description={word} />; // TODO
  }

  if (num !== undefined) {
    return <Navigate to={stored[Number(num) - 1]?.link ?? uri`/w/${word}`} replace />;
  }

  const matching = groupedEntries(conversions, stored);

  const shared = sharesHeader(matching);

  return <div className="page-content word-page">
    <nav className="word-page-toc">
      <ol>
        {matching.map((m) => <li key={m.hash}>
          <Link to={uri`#${m.anchor}`}>{shortPartName(lang.parts, m.part)}</Link>
        </li>)}
      </ol>
    </nav>
    <div className="content">
      <WordPageHeader entry={matching[0]} details={shared} />
      {matching.map((m) => <WordPageContent
        key={m.hash}
        entry={m}
        header={!shared}
        highlighted={m.anchor === target}
      />)}
    </div>
  </div>;
}
