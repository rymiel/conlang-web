import { AnchorButton, Icon, Tag } from "@blueprintjs/core";
import { Fragment, ReactNode } from "react";
import { Link } from "react-router-dom";

import { KeyValue } from "../config";
import { useSite } from "./context";
import { FullEntry } from "./types";

export function partName(parts: KeyValue, part: string, cls: string | null | undefined): string {
  return (parts[part] ?? part).replace("%", cls ?? "?");
}

export function shortPartName(parts: KeyValue, part: string): string {
  return (parts[part] ?? part).replace(/ \(.*\)$/, "");
}

/** A comma-separated list of links to words. */
export function WordLinks<E extends { readonly hash: string; readonly disp: string; readonly link: string }>({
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
      <Link to={to(e)}>
        <i>{e.disp}</i>
      </Link>
      {after?.(e)}
    </Fragment>)}
  </>;
}

export function ScriptCell({ entry }: { entry: FullEntry }) {
  const { tag } = useSite();
  return <span className="dual-script">
    <i>{entry.disp}</i>
    <span lang={tag}>{entry.script}</span>
  </span>;
}

export function StatusIcons({ entry }: { entry: FullEntry }) {
  const { entryStatus } = useSite();
  return entryStatus(entry).map((s) => <Icon key={s.title} icon={s.icon} intent={s.intent} title={s.title} />);
}

export function StatusTags({ entry }: { entry: FullEntry }) {
  const { entryStatus } = useSite();
  return entryStatus(entry).map((s) =>
    s.href !== undefined ? (
      <AnchorButton key={s.label} href={s.href} text={s.label} intent="primary" />
    ) : (
      <Tag key={s.label} size="large" intent={s.intent}>
        {s.label}
      </Tag>
    ),
  );
}
