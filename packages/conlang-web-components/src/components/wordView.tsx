import { H2, H4, Icon, IconSize, Tag } from "@blueprintjs/core";

import { ApiSection } from "../apiTypes";
import { useData, useSite } from "../site/context";
import { LabelText } from "../site/display";
import { meaningLabel, splitLabels } from "../site/labels";
import { SectionKind, SectionTitle, SIMPLE_SECTIONS } from "../site/sections";
import { Entry } from "../site/types";
import { TranslationGloss } from "./gloss";
import { Origin } from "./lineage";
import { RichText } from "./richText";
import { Phonemic, Phonetic } from "./transcription";

export function SectionHeading({ kind }: { kind: SectionKind }) {
  return <H4>
    {kind.name} <Icon icon={kind.icon} intent={kind.intent} size={IconSize.LARGE} />
  </H4>;
}

export function SectionContent({
  entry,
  section,
  origin = false,
  links = true,
}: {
  entry: Entry;
  section: ApiSection;
  /** Start with where the entry comes from (`Origin`), in its first Etymology. */
  origin?: boolean;
  /** Show the logged-in `[ edit ]` links beside a translation. */
  links?: boolean;
}) {
  const simple = SIMPLE_SECTIONS.find((k) => k.title === section.title);
  if (section.title === SectionTitle.TRANSLATION) {
    return <TranslationGloss entry={entry} section={section} links={links} />;
  } else if (simple !== undefined) {
    return <>
      <SectionHeading kind={simple} />
      {origin && <Origin entry={entry} />}
      <RichText text={section.content} on={entry.hash} />
    </>;
  } else {
    return <Tag size="large" intent="danger">
      Unknown section {section.title}.
    </Tag>;
  }
}

export function WordPageHeader({ entry, details = true }: { entry: Entry; details?: boolean }) {
  return <>
    <H2>{entry.lemma}</H2>
    {details && <HeaderLines entry={entry} />}
  </>;
}

/** The header's lines below the title, shared by a lemma's entries or shown under each one's part heading. */
export function HeaderLines({ entry }: { entry: Entry }) {
  const { tag } = useSite();
  return <>
    {entry.script !== undefined && <p className="word-pronunciation" lang={tag}>
      {entry.script}
    </p>}
    <Transcriptions entry={entry} />
  </>;
}

export function Transcriptions({ entry }: { entry: Entry }) {
  return <>
    <span className="word-pronunciation">
      <Phonemic>{entry.phonemic}</Phonemic>
    </span>
    {entry.phonetic !== undefined && <span className="word-pronunciation">
      <Phonetic>{entry.phonetic}</Phonetic>
    </span>}
  </>;
}

export function MeaningText({ prefix, eng }: { prefix?: string; eng: string }) {
  const { config } = useData();
  const labels = splitLabels(prefix).map((name) => meaningLabel(config.labels, name).label ?? { name });
  return <p>
    {labels.length > 0 && <i>
      (<LabelText labels={labels} />){" "}
    </i>}
    {eng}
  </p>;
}
