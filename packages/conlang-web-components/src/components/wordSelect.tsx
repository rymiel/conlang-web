import { Button, MenuItem } from "@blueprintjs/core";
import { ItemPredicate, ItemRenderer, Select } from "@blueprintjs/select";
import { useMemo } from "react";

import { useData } from "../site/context";
import { FullEntry } from "../site/types";
import { Abbr } from "./interlinear";

interface FilterableEntry {
  match: string;
  entry: FullEntry;
}

const filterDiacritics = (str: string) => str.normalize("NFD").replace(/\p{Diacritic}/gu, "");

function entryMatchString(entry: FullEntry): string {
  const normalizedEng = entry.meanings.map((i) => `(${i.prefix?.toLowerCase() ?? ""}) ${i.eng.toLowerCase()}`);
  const normalizedGloss = entry.gloss?.toLowerCase();

  console.log("doing mapping");
  return `${filterDiacritics(entry.lemma)} ${normalizedGloss} ${normalizedEng.join("; ")}`;
}

export function entryHasMatch(query: string, entry: FilterableEntry): boolean {
  if (query === "") return true;
  const normalizedQuery = filterDiacritics(query.toLowerCase());

  return entry.match.indexOf(normalizedQuery) >= 0;
}

const filterEntry: ItemPredicate<FilterableEntry> = (query: string, entry: FilterableEntry, _index, _exactMatch) => {
  return entryHasMatch(query, entry);
};

const renderEntry: ItemRenderer<FilterableEntry> = ({ entry }, { handleClick, handleFocus, modifiers }) => {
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

export function WordSelect({ onSelect }: { onSelect: (entry: FullEntry) => void }) {
  const { entries } = useData();
  const filterableEntries = useMemo(() => entries.map((e) => ({ entry: e, match: entryMatchString(e) })), [entries]);
  return <Select<FilterableEntry>
    // https://github.com/palantir/blueprint/pull/6999
    items={filterableEntries as FilterableEntry[]}
    itemPredicate={filterEntry}
    itemRenderer={renderEntry}
    noResults={<MenuItem disabled={true} text="No results." roleStructure="listoption" />}
    onItemSelect={({ entry }) => onSelect(entry)}
  >
    <Button icon="add" intent="primary" fill className="fill-height" />
  </Select>;
}
