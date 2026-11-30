import { H2, H4, Icon, IconSize, Tag } from "@blueprintjs/core";

import { ApiSection } from "../apiTypes";
import { useSite } from "../site/context";
import { SectionKind, SectionTitle, SIMPLE_SECTIONS } from "../site/sections";
import { FullEntry } from "../site/types";
import { TranslationLinks } from "./gloss";
import { InterlinearGloss, parseInterlinear } from "./interlinear";
import { Ancestry } from "./lineage";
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
  ancestry = false,
  links = true,
}: {
  entry: FullEntry;
  section: ApiSection;
  ancestry?: boolean;
  /** Show the logged-in `[ edit ]` links beside a translation. */
  links?: boolean;
}) {
  const simple = SIMPLE_SECTIONS.find((k) => k.title === section.title);
  if (section.title === SectionTitle.TRANSLATION) {
    return <InterlinearGloss
      data={parseInterlinear(section.content)}
      link
      indent
      extra={links ? <TranslationLinks entry={entry} section={section} /> : undefined}
    />;
  } else if (simple !== undefined) {
    return <>
      <SectionHeading kind={simple} />
      {ancestry && <Ancestry entry={entry} />}
      <RichText text={section.content} on={entry.hash} />
    </>;
  } else {
    return <Tag size="large" intent="danger">
      Unknown section {section.title}.
    </Tag>;
  }
}

export function WordPageHeader({ entry }: { entry: FullEntry }) {
  const { tag } = useSite();
  return <>
    <H2>{entry.disp}</H2>
    {entry.script !== undefined && <p className="word-pronunciation" lang={tag}>
      {entry.script}
    </p>}
    <Transcriptions entry={entry} />
  </>;
}

export function Transcriptions({ entry }: { entry: FullEntry }) {
  return <>
    <span className="word-pronunciation">
      <Phonemic>{entry.phonemic}</Phonemic>
    </span>
    <span className="word-pronunciation">
      <Phonetic>{entry.phonetic}</Phonetic>
    </span>
  </>;
}

export function Meaning({ prefix, eng }: { prefix?: string; eng: string }) {
  return <p>
    {prefix && <i>({prefix}) </i>}
    {eng}
  </p>;
}
