import { Blockquote, H2, H4, Icon, IconSize, NonIdealState } from "@blueprintjs/core";
import { Fragment } from "react";
import { Link, useParams } from "react-router-dom";

import { InterlinearGloss, InterlinearLines, parseInterlinear } from "../components/interlinear";
import { RichText } from "../components/richText";
import UserOnly from "../components/UserOnly";
import { useData, useSite } from "../site/context";
import { shortPartName } from "../site/display";
import { SIMPLE_SECTIONS } from "../site/sections";
import { FullEntry } from "../site/types";
import { ExampleUsage, linkKey, markSource, mentionsOf, useExampleIndex, useLinkIndex } from "../site/usages";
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

function Usages({ entry }: { entry: FullEntry }) {
  const { id } = useSite();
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
    {examples.length === 0 && groups.length === 0 && !docs && <NonIdealState icon="search" title="No usages found" />}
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
