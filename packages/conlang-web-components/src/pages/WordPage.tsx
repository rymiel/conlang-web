import { H3, NonIdealState, Tag } from "@blueprintjs/core";
import { useEffect, useRef } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router-dom";

import { AnchorButton } from "../components/button";
import { Ancestry, Descendants, RelatedTerms } from "../components/lineage";
import { DerivedTerms } from "../components/usages";
import UserOnly from "../components/UserOnly";
import { MeaningText, SectionContent, SectionHeading, WordPageHeader } from "../components/wordView";
import { partName, shortPartName } from "../config";
import { useData, useSite } from "../site/context";
import { StatusTags } from "../site/display";
import { sectionKind, SectionTitle } from "../site/sections";
import { Entry } from "../site/types";
import { uri } from "../util";

const ETYMOLOGY_SECTION = sectionKind(SectionTitle.ETYMOLOGY)!;

function WordPageContent({ entry, highlighted = false }: { entry: Entry; highlighted?: boolean }) {
  const { config: lang } = useData();
  const { EntryContent } = useSite();
  const ref = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    if (highlighted) {
      ref.current?.scrollIntoView();
    }
  }, [highlighted]);

  const partHeader = partName(lang.parts, entry.part, entry.class);
  const etymology = entry.sections.find((s) => s.title === SectionTitle.ETYMOLOGY);

  return <>
    <H3 className="word-meaning" id={entry.anchor} ref={ref}>
      {highlighted ? <mark>{partHeader}</mark> : partHeader}
      <UserOnly>
        <span className="edit-link">
          [ <Link to={uri`/edit/${entry.hash}`}>edit</Link> ]
        </span>
      </UserOnly>
    </H3>

    <StatusTags entry={entry} />
    {entry.obsolete && <Tag size="large" intent="danger">
      obsolete
    </Tag>}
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
    {etymology === undefined && <Ancestry entry={entry} heading={<SectionHeading kind={ETYMOLOGY_SECTION} />} />}
    {entry.sections.map((s) => <SectionContent key={s.hash} entry={entry} section={s} ancestry={s === etymology} />)}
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
  const { hash } = useLocation();

  const matching = entries.filter((e) => e.lemma === word);

  if (matching.length === 0) {
    return <NonIdealState icon="error" title="Unknown word" description={word} />; // TODO
  }

  if (num !== undefined) {
    return <Navigate to={matching[Number(num) - 1]?.link ?? uri`/w/${word}`} replace />;
  }

  const target = decodeURIComponent(hash.slice(1));
  return <div className="page-content word-page">
    <nav className="word-page-toc">
      <ol>
        {matching.map((m) => <li key={m.hash}>
          <Link to={uri`#${m.anchor}`}>{shortPartName(lang.parts, m.part)}</Link>
        </li>)}
      </ol>
    </nav>
    <div className="content">
      <WordPageHeader entry={matching[0]} /> {/* TODO: Be smarter about this? */}
      {matching.map((m) => <WordPageContent key={m.hash} entry={m} highlighted={m.anchor === target} />)}
    </div>
  </div>;
}
