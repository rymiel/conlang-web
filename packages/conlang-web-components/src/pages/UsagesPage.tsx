import { Blockquote, H2, H4, Icon, IconSize, NonIdealState } from "@blueprintjs/core";
import { Fragment, Suspense, use } from "react";
import { Link, useParams } from "react-router-dom";

import { InterlinearGloss, InterlinearLines, parseInterlinear } from "../components/interlinear";
import { RichText } from "../components/richText";
import UserOnly from "../components/UserOnly";
import { useData, useSite } from "../site/context";
import { shortPartName } from "../site/display";
import { LanguageId, LANGUAGES } from "../site/languages";
import { loadRelated } from "../site/related";
import { SIMPLE_SECTIONS } from "../site/sections";
import { FullEntry } from "../site/types";
import {
  ExampleUsage,
  linkKey,
  markSource,
  mentionsOf,
  relatedLinkIndex,
  useExampleIndex,
  useLinkIndex,
} from "../site/usages";
import { uri } from "../util";

function markedExample({ section, segments }: ExampleUsage): InterlinearLines {
  const [source, gloss, translation] = parseInterlinear(section.content);
  return [markSource(source, segments), gloss, translation.replaceAll("*", "")];
}

function Example({ usage }: { usage: ExampleUsage }) {
  const { entry, nth, section } = usage;
  return <li>
    <p>
      <Link to={entry.link}>{entry.disp}</Link> ({nth})
    </p>
    <dl>
      <dd>
        <InterlinearGloss
          data={markedExample(usage)}
          link
          indent
          extra={
            <UserOnly>
              <span className="edit-link">
                [ <Link to={uri`/edit/${entry.hash}/${section.hash}`}>edit</Link> ]
              </span>
            </UserOnly>
          }
        />
      </dd>
    </dl>
  </li>;
}

function LanguageMentions({ language, entry }: { language: LanguageId; entry: FullEntry }) {
  const { id } = useSite();
  const related = use(loadRelated(language));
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
        <a href={m.entry.link}>{m.entry.disp}</a>
        {m.meaning !== undefined && ` (${m.meaning})`}
        <Blockquote>
          <RichText text={m.section.content} language={related.id} />
        </Blockquote>
      </li>)}
      {docs && <li>
        Mentioned in the <a href={`${related.language.url}/docs`}>{related.language.name} grammar docs</a>.
      </li>}
    </ul>
  </>;
}

function OtherLanguages({ entry }: { entry: FullEntry }) {
  const { id } = useSite();
  const others = (Object.keys(LANGUAGES) as LanguageId[]).filter((l) => l !== id);
  return others.map((l) => <Suspense key={l} fallback={null}>
    <LanguageMentions language={l} entry={entry} />
  </Suspense>);
}

function Usages({ entry }: { entry: FullEntry }) {
  const { id, language } = useSite();
  const { config } = useData();
  const links = useLinkIndex();
  const examples = useExampleIndex().get(entry.hash) ?? [];
  const mentions = mentionsOf(links, id, entry);
  const docs = links.docs.has(linkKey(id, entry.hash));
  const groups = SIMPLE_SECTIONS.map(
    ([title, name, iconProps]) => [title, name, iconProps, mentions.filter((m) => m.section.title === title)] as const,
  ).filter(([, , , found]) => found.length > 0);

  return <>
    <H2>
      Usages of <Link to={entry.link}>{entry.disp}</Link> ({shortPartName(config.parts, entry.part)})
    </H2>
    {examples.length === 0 && groups.length === 0 && !docs && <NonIdealState
      icon="search"
      title={`No usages in ${language}`}
    />}
    {examples.length > 0 && <>
      <H4>
        Examples <Icon icon="label" size={IconSize.LARGE} />
      </H4>
      <ul>{examples.map((u) => <Example key={u.section.hash} usage={u} />)}</ul>
    </>}
    {groups.map(([title, name, iconProps, found]) => <Fragment key={title}>
      <H4>
        {name} <Icon {...iconProps} size={IconSize.LARGE} />
      </H4>
      <ul>
        {found.map((m) => <li key={m.section.hash}>
          <Link to={m.entry.link}>{m.entry.disp}</Link>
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
