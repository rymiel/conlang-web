import { Icon, Tag } from "@blueprintjs/core";
import { Fragment, ReactNode } from "react";
import { Link } from "react-router-dom";

import { partName } from "../config";
import { useData, usePartDetails, useSite, type TitledWord } from "./context";
import { type Label } from "./labels";
import { displayLemma, LanguageInfo } from "./languages";
import { AnyEntry, Entry } from "./types";

/** A link to a word; with `language`, its lemma is marked as that language's (`displayLemma`). */
export function WordLink({
  entry,
  to = entry.link,
  language,
}: {
  entry: Pick<AnyEntry, "lemma" | "link">;
  to?: string;
  language?: LanguageInfo;
}) {
  const text = <i>{language ? displayLemma(language, entry.lemma) : entry.lemma}</i>;
  return to.startsWith("/") ? <Link to={to}>{text}</Link> : <a href={to}>{text}</a>;
}

/** A comma-separated list of links to words. */
export function WordLinks<E extends Pick<AnyEntry, "hash" | "lemma" | "link">>({
  entries,
  to = (e) => e.link,
  after,
}: {
  entries: readonly E[];
  to?: (entry: E) => string;
  after?: (entry: E) => ReactNode;
}) {
  return <>
    {entries.map((e, i) => <Fragment key={e.hash}>
      {i > 0 && ", "}
      <WordLink entry={e} to={to(e)} />
      {after?.(e)}
    </Fragment>)}
  </>;
}

export function ReverseEntry({ entry }: { entry: Entry }) {
  const meaning = entry.meanings.map((m) => m.eng).join("; ");
  return <>
    <WordLink entry={entry} />: <StatusIcons entry={entry} /> ({entry.part}) "{meaning}"
  </>;
}

/** Labels as text, each with its description as a tooltip when it has one. */
export function LabelText({ labels }: { labels: readonly Label[] }) {
  return labels.map((label, i) => <Fragment key={label.name}>
    {i > 0 && ", "}
    {label.description === undefined ? label.name : <abbr title={label.description}>{label.name}</abbr>}
  </Fragment>);
}

/** A word's part title, as `usePartTitle`, with the labels' descriptions as tooltips. */
export function PartTitleText({ word }: { word: TitledWord }) {
  const { config } = useData();
  const details = usePartDetails()(word);
  return <>
    {partName(config.parts, word.part)}
    {details.length > 0 && <>
      {" "}
      (<LabelText labels={details} />)
    </>}
  </>;
}

export function StatusIcons({ entry }: { entry: Entry }) {
  const { entryStatus } = useSite();
  return entryStatus(entry).map((s) => <Icon key={s.title} icon={s.icon} intent={s.intent} title={s.title} />);
}

export function StatusTags({ entry }: { entry: Entry }) {
  const { entryStatus } = useSite();
  return entryStatus(entry).map((s) => <Tag key={s.label} size="large" intent={s.intent}>
    {s.label}
  </Tag>);
}
