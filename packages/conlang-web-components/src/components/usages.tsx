import { Callout, H4, Icon, IconSize } from "@blueprintjs/core";
import { Fragment, ReactNode } from "react";
import { Link } from "react-router-dom";

import { useData, useSite } from "../site/context";
import { setsOf } from "../site/coordinates";
import { WordLinks } from "../site/display";
import { Entry } from "../site/types";
import { Derivation, derivedTerms, linkKey, mentionsOf, useLinkIndex } from "../site/usages";
import { uri } from "../util";
import { InlineDescendants, RelatedWord } from "./lineage";

function DerivationList({ tree }: { tree: readonly Derivation[] }) {
  return <ul>
    {tree.map((d) => <li key={d.entry.hash}>
      <RelatedWord entry={d.entry} />
      <InlineDescendants entry={d.entry} />
      {d.children.length > 0 && <DerivationList tree={d.children} />}
    </li>)}
  </ul>;
}

export function DerivedTerms({ entry }: { entry: Entry }) {
  const { id } = useSite();
  const tree = derivedTerms(useLinkIndex(), id, entry);
  if (tree.length === 0) return null;
  return <>
    <H4>
      Derived terms <Icon icon="git-branch" size={IconSize.LARGE} />
    </H4>
    <DerivationList tree={tree} />
  </>;
}

/** What links to the entry, or to one of its meanings when given, which deleting it would break. */
export function LinkWarning({ entry, meaning }: { entry: Entry; meaning?: string }) {
  const { id } = useSite();
  const index = useLinkIndex();
  const { collocations, config } = useData();
  const linkers = [
    ...mentionsOf(index, id, entry, meaning).map((m) => m.entry),
    ...collocations.of(entry.hash, meaning),
  ];
  const linking = [...new Map(linkers.map((e) => [e.hash, e])).values()];
  const sets = meaning === undefined ? setsOf(config.coordinates, entry.hash) : [];
  const docs = index.docs.has(linkKey(id, entry.hash, meaning));
  const sources: ReactNode[] = [
    ...(linking.length > 0 ? [<WordLinks key="words" entries={linking} />] : []),
    ...sets.map((set) => <Fragment key={set.name}>
      the coordinate set <i>{set.name}</i>
    </Fragment>),
    ...(docs ? ["the grammar docs"] : []),
  ];
  if (sources.length === 0) return null;
  return <Callout intent="warning" compact>
    Linked from{" "}
    {sources.map((source, i) => <Fragment key={i}>
      {i > 0 && (i === sources.length - 1 ? " and " : ", ")}
      {source}
    </Fragment>)}
    . Deleting this {meaning === undefined ? "entry" : "meaning"} leaves missing links there.{" "}
    <Link to={uri`/usages/${entry.hash}`}>All usages</Link>
  </Callout>;
}
