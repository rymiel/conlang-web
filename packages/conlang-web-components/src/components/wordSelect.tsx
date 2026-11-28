import { Button, MenuItem } from "@blueprintjs/core";
import { ItemListPredicate, ItemRenderer, Select } from "@blueprintjs/select";
import { ReactNode, useCallback } from "react";

import { useData } from "../site/context";
import { RelatedEntry } from "../site/related";
import { SearchResult, useSearch } from "../site/search";
import { FullEntry } from "../site/types";
import { Abbr } from "./interlinear";

const renderEntry: ItemRenderer<RelatedEntry> = (entry, { handleClick, handleFocus, modifiers }) => {
  if (!modifiers.matchesPredicate) {
    return null;
  }
  let eng = entry.meanings[0]?.eng;
  if (entry.meanings.length > 1) {
    eng += "; ...";
  }
  return <MenuItem
    active={modifiers.active}
    disabled={modifiers.disabled}
    key={entry.hash}
    label={entry.part}
    onClick={handleClick}
    onFocus={handleFocus}
    roleStructure="listoption"
    text={
      <>
        {entry.disp}:
        {entry.gloss && <>
          {" "}
          (<Abbr>{entry.gloss}</Abbr>)
        </>}{" "}
        {eng}
      </>
    }
  />;
};

/** A picker over any language's entries, searched with `search`. */
export function EntrySelect<E extends RelatedEntry>({
  entries,
  search,
  onSelect,
  children,
}: {
  entries: readonly E[];
  search: (query: string) => SearchResult<E>;
  onSelect: (entry: E) => void;
  children?: ReactNode;
}) {
  const filter: ItemListPredicate<E> = useCallback((query, items) => search(query).entries ?? items, [search]);
  return <Select<E>
    // https://github.com/palantir/blueprint/pull/6999
    items={entries as E[]}
    itemListPredicate={filter}
    itemRenderer={renderEntry}
    noResults={<MenuItem disabled={true} text="No results." roleStructure="listoption" />}
    onItemSelect={onSelect}
  >
    {children ?? <Button icon="add" intent="primary" fill className="fill-height" />}
  </Select>;
}

export function WordSelect({ onSelect, children }: { onSelect: (entry: FullEntry) => void; children?: ReactNode }) {
  const { entries } = useData();
  const search = useSearch(entries);
  return <EntrySelect entries={entries} search={search} onSelect={onSelect}>
    {children}
  </EntrySelect>;
}
