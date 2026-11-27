import { H3, NonIdealState, Tag } from "@blueprintjs/core";
import { useEffect, useRef } from "react";
import { Link, useParams } from "react-router-dom";

import { AnchorButton } from "../components/button";
import { Ancestry, Descendants, RelatedTerms } from "../components/lineage";
import { DerivedTerms } from "../components/usages";
import UserOnly from "../components/UserOnly";
import { Meaning, SectionContent, SectionHeading, WordPageHeader } from "../components/wordView";
import { useData, useSite } from "../site/context";
import { partName, shortPartName, StatusTags } from "../site/display";
import { SectionTitle, SIMPLE_SECTIONS } from "../site/sections";
import { FullEntry } from "../site/types";
import { uri } from "../util";

const ETYMOLOGY_SECTION = SIMPLE_SECTIONS.find(([title]) => title === SectionTitle.ETYMOLOGY)!;

function WordPageContent({ entry, highlighted = false }: { entry: FullEntry; highlighted?: boolean }) {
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
    <H3 className="word-meaning" ref={ref}>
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
        <Meaning prefix={m.prefix} eng={m.eng} />
        {m.sections.length > 0 && <dl>
          {m.sections.map((s) => <dd key={s.hash}>
            <SectionContent entry={entry} section={s} on={entry.hash} />
          </dd>)}
        </dl>}
      </li>)}
    </ol>
    {etymology === undefined && <Ancestry entry={entry} heading={<SectionHeading title={ETYMOLOGY_SECTION} />} />}
    {entry.sections.map((s) => <SectionContent
      key={s.hash}
      entry={entry}
      section={s}
      on={entry.hash}
      ancestry={s === etymology}
    />)}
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

  const matching = entries.filter((e) => e.lemma === word);

  if (matching.length === 0) {
    return <NonIdealState icon="error" title="Unknown word" description={word} />; // TODO
  }

  const parts = matching.map((i) => shortPartName(lang.parts, i.part));
  return <div className="page-content word-page">
    <nav className="word-page-toc">
      <ol>
        {parts.map((i, j) => <li key={j}>
          <Link to={uri`/w/${word}/${j + 1}`}>{i}</Link>
        </li>)}
      </ol>
    </nav>
    <div className="content">
      <WordPageHeader entry={matching[0]} /> {/* TODO: Be smarter about this? */}
      {matching.map((m, i) => <WordPageContent key={m.hash} entry={m} highlighted={String(i + 1) == num} />)}
    </div>
  </div>;
}
