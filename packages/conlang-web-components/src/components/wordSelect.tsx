import { Button, MenuItem } from "@blueprintjs/core";
import { ItemListPredicate, ItemRenderer, Select } from "@blueprintjs/select";
import { ReactNode, useCallback } from "react";

import { useData } from "../site/context";
import { useSearch } from "../site/search";
import { FullEntry } from "../site/types";
import { Abbr } from "./interlinear";

const renderEntry: ItemRenderer<FullEntry> = (entry, { handleClick, handleFocus, modifiers }) => {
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

export function WordSelect({ onSelect, children }: { onSelect: (entry: FullEntry) => void; children?: ReactNode }) {
  const { entries } = useData();
  const search = useSearch(entries);
  const filter: ItemListPredicate<FullEntry> = useCallback((query, items) => search(query).entries ?? items, [search]);
  return <Select<FullEntry>
    // https://github.com/palantir/blueprint/pull/6999
    items={entries as FullEntry[]}
    itemListPredicate={filter}
    itemRenderer={renderEntry}
    noResults={<MenuItem disabled={true} text="No results." roleStructure="listoption" />}
    onItemSelect={onSelect}
  >
    {children ?? <Button icon="add" intent="primary" fill className="fill-height" />}
  </Select>;
}
