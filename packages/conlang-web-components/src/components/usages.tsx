import { Callout, H4, Icon, IconSize } from "@blueprintjs/core";
import { Link } from "react-router-dom";

import { useSite } from "../site/context";
import { WordLinks } from "../site/display";
import { FullEntry } from "../site/types";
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

export function DerivedTerms({ entry }: { entry: FullEntry }) {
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

export function LinkWarning({ entry }: { entry: FullEntry }) {
  const { id } = useSite();
  const index = useLinkIndex();
  const linking = [...new Map(mentionsOf(index, id, entry).map((m) => [m.entry.hash, m.entry])).values()];
  const docs = index.docs.has(linkKey(id, entry.hash));
  if (linking.length === 0 && !docs) return null;
  return <Callout intent="warning" compact>
    Linked from <WordLinks entries={linking} />
    {docs && (linking.length > 0 ? " and the grammar docs" : "the grammar docs")}. Deleting this entry leaves missing
    links there. <Link to={uri`/usages/${entry.hash}`}>All usages</Link>
  </Callout>;
}
