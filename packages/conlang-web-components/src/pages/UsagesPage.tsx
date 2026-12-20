import { Blockquote, H2, H4, Icon, IconSize, NonIdealState } from "@blueprintjs/core";
import { Fragment, Suspense } from "react";
import { Link, useParams } from "react-router-dom";

import { CollocationLine } from "../components/collocations";
import { CoordinateLine } from "../components/coordinates";
import { TranslationGloss } from "../components/gloss";
import { InterlinearLines, parseInterlinear } from "../components/interlinear";
import { RichText } from "../components/richText";
import { SectionHeading } from "../components/wordView";
import { partName } from "../config";
import { useData, useSite } from "../site/context";
import { setsOf } from "../site/coordinates";
import { WordLink } from "../site/display";
import { LanguageId, LANGUAGES } from "../site/languages";
import { useRelated } from "../site/related";
import { sectionKind, SectionTitle, SIMPLE_SECTIONS } from "../site/sections";
import { Entry } from "../site/types";
import {
  ExampleUsage,
  linkKey,
  markSource,
  mentionsOf,
  relatedLinkIndex,
  useExampleIndex,
  useLinkIndex,
} from "../site/usages";

const COORDINATE_SECTION = sectionKind(SectionTitle.COORDINATE)!;

function markedExample({ section, segments }: ExampleUsage): InterlinearLines {
  const [source, gloss, translation] = parseInterlinear(section.content);
  return [markSource(source, segments), gloss, translation.replaceAll("*", "")];
}

function Example({ usage }: { usage: ExampleUsage }) {
  const { entry, nth, section } = usage;
  return <li>
    <p>
      <WordLink entry={entry} /> ({nth})
    </p>
    <dl>
      <dd>
        <TranslationGloss entry={entry} section={section} lines={markedExample(usage)} />
      </dd>
    </dl>
  </li>;
}

function LanguageMentions({ language, entry }: { language: LanguageId; entry: Entry }) {
  const { id } = useSite();
  const related = useRelated(language);
  if (related === null) return null;
  const index = relatedLinkIndex(related);
  const mentions = mentionsOf(index, id, entry);
  const docs = index.docs.has(linkKey(id, entry.hash));
  if (mentions.length === 0 && !docs) return null;
  return <>
    <H4>
      {related.language.name} <Icon icon="translate" size={IconSize.LARGE} />
    </H4>
    <ul>
      {mentions.map((m) => <li key={m.section.hash}>
        <WordLink entry={m.entry} />
        {m.meaning !== undefined && ` (${m.meaning})`}
        <Blockquote>
          <RichText text={m.section.content} language={related.id} on={entry.hash} />
        </Blockquote>
      </li>)}
      {docs && <li>
        Mentioned in the <a href={`${related.language.url}/docs`}>{related.language.name} grammar docs</a>.
      </li>}
    </ul>
  </>;
}

function OtherLanguages({ entry }: { entry: Entry }) {
  const { id } = useSite();
  const others = (Object.keys(LANGUAGES) as LanguageId[]).filter((l) => l !== id);
  return others.map((l) => <Suspense key={l} fallback={null}>
    <LanguageMentions language={l} entry={entry} />
  </Suspense>);
}

function Usages({ entry }: { entry: Entry }) {
  const { id, language } = useSite();
  const { config, collocations: index } = useData();
  const links = useLinkIndex();
  const examples = useExampleIndex().get(entry.hash) ?? [];
  const mentions = mentionsOf(links, id, entry);
  const collocations = index.of(entry.hash);
  const sets = setsOf(config.coordinates, entry.hash);
  const docs = links.docs.has(linkKey(id, entry.hash));
  const groups = SIMPLE_SECTIONS.map((kind) => ({
    kind,
    found: mentions.filter((m) => m.section.title === kind.title),
  })).filter((g) => g.found.length > 0);

  return <>
    <H2>
      Usages of <WordLink entry={entry} /> ({partName(config.parts, entry.part)})
    </H2>
    {examples.length === 0 &&
      collocations.length === 0 &&
      sets.length === 0 &&
      groups.length === 0 &&
      !docs && <NonIdealState icon="search" title={`No usages in ${language}`} />}
    {examples.length > 0 && <>
      <H4>
        Examples <Icon icon="label" size={IconSize.LARGE} />
      </H4>
      <ul>{examples.map((u) => <Example key={u.section.hash} usage={u} />)}</ul>
    </>}
    {collocations.length > 0 && <>
      <H4>
        Collocations <Icon icon="link" size={IconSize.LARGE} />
      </H4>
      <ul>
        {collocations.map((c) => <li key={c.hash}>
          <CollocationLine collocation={c} member={entry} />
        </li>)}
      </ul>
    </>}
    {sets.length > 0 && <>
      <SectionHeading kind={COORDINATE_SECTION} />
      <ul>
        {sets.map((set) => <li key={set.name}>
          <CoordinateLine set={set} current={entry.hash} />
        </li>)}
      </ul>
    </>}
    {groups.map(({ kind, found }) => <Fragment key={kind.title}>
      <SectionHeading kind={kind} />
      <ul>
        {found.map((m) => <li key={m.section.hash}>
          <WordLink entry={m.entry} />
          {m.meaning !== undefined && ` (${m.meaning})`}
          <Blockquote>
            <RichText text={m.section.content} on={entry.hash} />
          </Blockquote>
        </li>)}
      </ul>
    </Fragment>)}
    {docs && <>
      <H4>
        Docs <Icon icon="manual" size={IconSize.LARGE} />
      </H4>
      <p>
        Mentioned in the <Link to="/docs">grammar docs</Link>.
      </p>
    </>}
    <OtherLanguages entry={entry} />
  </>;
}

export default function UsagesPage() {
  const { entries } = useData();
  const { hash } = useParams() as { hash: string };
  const entry = entries.find((e) => e.hash === hash);

  return <div className="page-content usages-page">
    {entry === undefined ? (
      <NonIdealState icon="error" title="Unknown word" description={hash} />
    ) : (
      <Usages entry={entry} />
    )}
  </div>;
}
