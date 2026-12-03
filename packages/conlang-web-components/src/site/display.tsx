import { Icon, Tag } from "@blueprintjs/core";
import { Fragment, ReactNode } from "react";
import { Link } from "react-router-dom";

import { useSite } from "./context";
import { AnyEntry, Entry } from "./types";

export function WordLink({ entry, to = entry.link }: { entry: Pick<AnyEntry, "disp" | "link">; to?: string }) {
  const text = <i>{entry.disp}</i>;
  return to.startsWith("/") ? <Link to={to}>{text}</Link> : <a href={to}>{text}</a>;
}

/** A comma-separated list of links to words. */
export function WordLinks<E extends Pick<AnyEntry, "hash" | "disp" | "link">>({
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

export function ScriptCell({ entry }: { entry: Entry }) {
  const { tag } = useSite();
  return <span className="dual-script">
    <i>{entry.disp}</i>
    <span lang={tag}>{entry.script}</span>
  </span>;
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
