import { Tag } from "@blueprintjs/core";
import { useMemo } from "react";
import { Link } from "react-router-dom";

import { ReverseLookup, ReverseResult } from "common/types";
import { FullEntry } from "providers/dictionary";

function Terminal({ entry }: { entry: FullEntry }) {
  const meaning = entry.meanings.map((m) => m.eng).join("; ");
  const tag = entry.tag === undefined ? undefined : <Tag intent="danger">{entry.tag}</Tag>;
  return <>
    <Link to={entry.link}>
      <i>{entry.disp}</i>
    </Link>
    : {tag} ({entry.extra}) "{meaning}"
  </>;
}

export function useReverseLookup(entries: readonly FullEntry[] | null): ReverseLookup {
  const lookup = useMemo(() => {
    if (entries === null) return null;
    return (query: string): ReverseResult => {
      const found = entries.filter((e) => e.sol === query);
      return { items: found.map((entry) => <Terminal key={entry.hash} entry={entry} />), entries: found };
    };
  }, [entries]);

  return { formsCount: entries === null ? "..." : `${entries.length} lemmas`, lookup };
}
