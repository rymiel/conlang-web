import { Button, H2, H3, H4, Icon, IconSize, NonIdealState, Tag } from "@blueprintjs/core";
import { Fragment, ReactElement, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { coalesceInterlinearData, InterlinearGloss, parseInterlinear } from "../components/interlinear";
import { Ancestry, Descendants } from "../components/lineage";
import { RichText } from "../components/richText";
import { Phonemic, Phonetic } from "../components/transcription";
import UserOnly from "../components/UserOnly";
import { useData, useSite } from "../site/context";
import { partName, shortPartName, StatusTags } from "../site/display";
import { SectionTitle, SIMPLE_SECTIONS } from "../site/sections";
import { useExamples } from "../site/translations";
import { FullEntry, FullSection } from "../site/types";
import { uri } from "../util";

function SectionHeading({ title }: { title: (typeof SIMPLE_SECTIONS)[number] }) {
  const [, name, iconProps] = title;
  return <H4>
    {name} <Icon {...iconProps} size={IconSize.LARGE} />
  </H4>;
}

const ETYMOLOGY_SECTION = SIMPLE_SECTIONS.find(([title]) => title === SectionTitle.ETYMOLOGY)!;

function SectionContent({
  entry,
  section,
  on,
  ancestry = false,
}: {
  entry: FullEntry;
  section: FullSection;
  on: string;
  ancestry?: boolean;
}) {
  const simple = SIMPLE_SECTIONS.find(([title]) => section.title === title);
  if (section.title === SectionTitle.TRANSLATION) {
    const extra = <UserOnly>
      <span className="edit-link">
        [ <Link to={uri`/edit/${entry.hash}/${section.hash}`}>edit</Link> ]
      </span>
    </UserOnly>;
    return <InterlinearGloss data={parseInterlinear(section.content)} link indent extra={extra} />;
  } else if (simple !== undefined) {
    return <>
      <SectionHeading title={simple} />
      {ancestry && <Ancestry entry={entry} />}
      <RichText text={section.content} on={on} />
    </>;
  } else {
    return <Tag size="large" intent="danger">
      Unknown section {section.title}.
    </Tag>;
  }
}

function WordPageHeader({ entry }: { entry: FullEntry }) {
  const { tag } = useSite();
  return <>
    <H2>{entry.disp}</H2>
    {entry.script !== undefined && <p className="word-pronunciation" lang={tag}>
      {entry.script}
    </p>}
    <span className="word-pronunciation">
      <Phonemic>{entry.phonemic}</Phonemic>
    </span>
    <span className="word-pronunciation">
      <Phonetic>{entry.phonetic}</Phonetic>
    </span>
  </>;
}

function Meaning({ prefix, eng }: { prefix?: string; eng: string }) {
  return <p>
    {prefix && <i>({prefix}) </i>}
    {eng}
  </p>;
}

// TODO: move to its own page?
function useTranslationUsages(entry: FullEntry, entries: readonly FullEntry[]): ReactElement[] {
  const { useReverseLookup } = useSite();
  const { lookup } = useReverseLookup(entries);
  const examples = useExamples(entries);
  const translations = examples.flatMap((e) => e.sections.map((s, i) => [e, s, i + 1] as const));
  const relevant = translations.filter(([_, s]) => {
    const { srcParts } = coalesceInterlinearData(parseInterlinear(s.content));
    // TODO: use srcWords instead for multi-word matches?
    return srcParts.some((w) => lookup(w).entries.includes(entry));
  });
  return relevant.map(([e, s, i]) => <Link to={uri`/translations/${s.hash}`} key={s.hash}>
    {e.entry.disp} {e.nth}. {i}.
  </Link>);
}

function useEtymologyUsages(entry: FullEntry, entries: readonly FullEntry[]): ReactElement[] {
  const etymologies = entries.flatMap((e) =>
    e.sections.filter((s) => s.title === SectionTitle.ETYMOLOGY).map((s) => [e, s] as const),
  );
  const relevant = etymologies.filter(([_, s]) => s.content.includes(entry.hash));
  return relevant.map(([e, s]) => <Link to={e.link} key={s.hash}>
    {e.disp} etym.
  </Link>);
}

function LookupInfo({ entry, entries }: { entry: FullEntry; entries: readonly FullEntry[] }) {
  const translationUsages = useTranslationUsages(entry, entries);
  const etymologyUsages = useEtymologyUsages(entry, entries);
  const total = translationUsages.length + etymologyUsages.length;
  return <>
    <span>
      {total} usage{total === 1 ? "" : "s"} found:
    </span>
    {translationUsages.map((i, j) => <Fragment key={j}> {i};</Fragment>)}
    {etymologyUsages.map((i, j) => <Fragment key={j}> {i};</Fragment>)}
  </>;
}

function LookupButton({ entry }: { entry: FullEntry }) {
  const { entries } = useData();
  const [run, setRun] = useState(false);
  return run === false ? (
    <Button text="Find usages" intent="primary" onClick={() => setRun(true)} />
  ) : (
    <LookupInfo entry={entry} entries={entries} />
  );
}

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
    <Descendants entry={entry} />
    <EntryContent entry={entry} />
    <UserOnly>
      <LookupButton entry={entry} />
    </UserOnly>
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
