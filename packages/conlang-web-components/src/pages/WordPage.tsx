import { H3, NonIdealState } from "@blueprintjs/core";
import { Link, Navigate, useParams } from "react-router-dom";

import { AnchorButton } from "../components/button";
import { CollocationLine, CollocationMembers } from "../components/collocations";
import { CoordinateTerms } from "../components/coordinates";
import { Descendants, Origin, RelatedTerms } from "../components/lineage";
import { DerivedTerms } from "../components/usages";
import UserOnly from "../components/UserOnly";
import { HeaderLines, MeaningText, SectionContent, SectionHeading, WordPageHeader } from "../components/wordView";
import { partName } from "../config";
import { useData, useSite } from "../site/context";
import { groupedEntries } from "../site/conversions";
import { PartTitleText, StatusTags } from "../site/display";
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
  const { EntryContent } = useSite();
  const { collocations } = useData();
  const etymology = entry.sections.find((s) => s.title === SectionTitle.ETYMOLOGY);

  return <>
    <H3 className={highlighted ? "word-meaning hash-target" : "word-meaning"} id={entry.anchor}>
      <PartTitleText word={entry} />
      <UserOnly>
        <span className="edit-link">
          [ <Link to={uri`/edit/${entry.hash}`}>edit</Link> ]
        </span>
      </UserOnly>
    </H3>
    {header && <div>
      <HeaderLines entry={entry} />
    </div>}

    <CollocationMembers entry={entry} />
    <StatusTags entry={entry} />
    <ol>
      {entry.meanings.map((m) => {
        const found = collocations.of(entry.hash, m.hash);
        return <li key={m.hash}>
          <MeaningText prefix={m.prefix} eng={m.eng} />
          {m.sections.length > 0 && <dl>
            {m.sections.map((s) => <dd key={s.hash}>
              <SectionContent entry={entry} section={s} />
            </dd>)}
          </dl>}
          {found.length > 0 && <dl className="word-collocations">
            {found.map((c) => <dd key={c.hash}>
              <CollocationLine collocation={c} member={entry} />
            </dd>)}
          </dl>}
        </li>;
      })}
    </ol>
    {etymology === undefined && <Origin entry={entry} heading={<SectionHeading kind={ETYMOLOGY_SECTION} />} />}
    {entry.sections.map((s) => <SectionContent key={s.hash} entry={entry} section={s} origin={s === etymology} />)}
    <CoordinateTerms entry={entry} />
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
  const { entries, config: lang, conversions } = useData();
  const { word, num } = useParams() as { word: string; num?: string };
  const target = useHashTarget();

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
          <Link to={uri`#${m.anchor}`}>{partName(lang.parts, m.part)}</Link>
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
