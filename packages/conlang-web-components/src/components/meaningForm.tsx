import { InputGroup, Menu, MenuDivider, MenuItem, Tag } from "@blueprintjs/core";
import { ItemPredicate, ItemRenderer, MultiSelect } from "@blueprintjs/select";
import { Fragment } from "react";

import { useData } from "../site/context";
import {
  joinLabels,
  LabelledWord,
  meaningGroups,
  MeaningLabel,
  meaningLabel,
  meaningLabelProblems,
  splitLabels,
} from "../site/labels";
import { MeaningFields } from "../site/types";

export function canSaveMeaning(draft: MeaningFields): boolean {
  return draft.eng.trim() !== "";
}

const renderLabel: ItemRenderer<MeaningLabel> = (item, { handleClick, handleFocus, modifiers }) => {
  if (!modifiers.matchesPredicate) return null;
  return <MenuItem
    key={item.name}
    active={modifiers.active}
    text={item.name}
    label={item.label?.description}
    onClick={handleClick}
    onFocus={handleFocus}
    roleStructure="listoption"
    shouldDismissPopover={false}
  />;
};

const filterLabel: ItemPredicate<MeaningLabel> = (query, item) =>
  item.name.toLowerCase().includes(query.trim().toLowerCase());

/** A label can't contain the comma that separates them in a prefix. */
const createLabel = (query: string): MeaningLabel => ({ name: query.replaceAll(",", " ").replace(/\s+/g, " ").trim() });

/**
 * The meaning's labels, from the meaning groups offered on the word's part. Anything else takes "Create", and shows
 * as a one-off.
 */
function LabelSelect({
  value,
  part,
  onChange,
}: {
  value: string | undefined;
  part: string;
  onChange: (prefix: string | undefined) => void;
}) {
  const { config } = useData();
  const groups = config.labels;
  const selected = splitLabels(value).map((name) => meaningLabel(groups, name));
  const offered = meaningGroups(groups, part).flatMap((group) =>
    group.labels
      .filter((l) => !selected.some((s) => s.name === l.name))
      .map((label) => ({ name: label.name, group, label })),
  );
  const set = (names: string[]) => onChange(joinLabels(groups, names));

  return <MultiSelect<MeaningLabel>
    className="edit-meaning-prefix"
    items={offered}
    selectedItems={selected}
    itemsEqual="name"
    itemRenderer={renderLabel}
    itemPredicate={filterLabel}
    itemListRenderer={({ filteredItems, renderItem, renderCreateItem, itemsParentRef, menuProps }) => {
      const create = renderCreateItem();
      return <Menu ulRef={itemsParentRef} {...menuProps}>
        {filteredItems.map((item, i) => <Fragment key={item.name}>
          {item.group !== filteredItems[i - 1]?.group && <MenuDivider title={item.group?.name} />}
          {renderItem(item, i)}
        </Fragment>)}
        {create != null && filteredItems.length > 0 && <MenuDivider />}
        {create}
        {create == null && filteredItems.length === 0 && <MenuItem
          disabled
          text="No labels"
          roleStructure="listoption"
        />}
      </Menu>;
    }}
    createNewItemFromQuery={createLabel}
    createNewItemRenderer={(query, active, handleClick) => {
      const name = createLabel(query).name;
      if (name === "") return undefined;
      return <MenuItem
        icon="add"
        text={`Create “${name}”`}
        active={active}
        onClick={handleClick}
        roleStructure="listoption"
        shouldDismissPopover={false}
      />;
    }}
    onItemSelect={(item) => set([...selected.map((s) => s.name), item.name])}
    onRemove={(item) => set(selected.filter((s) => s.name !== item.name).map((s) => s.name))}
    tagRenderer={(item) => item.name}
    tagInputProps={{
      inputProps: { "aria-label": "Labels" },
      tagProps: (_, index) => {
        const oneOff = selected[index]?.group === undefined;
        return { minimal: oneOff, title: oneOff ? "Not in the labels config" : selected[index]?.label?.description };
      },
    }}
    popoverProps={{ minimal: true, matchTargetWidth: true }}
    resetOnSelect
    placeholder="Labels"
  />;
}

/** Controlled inputs for a meaning's own fields. */
export function MeaningForm({
  value,
  onChange,
  word,
  autoFocus = false,
}: {
  value: MeaningFields;
  onChange: (value: MeaningFields) => void;
  /** The word the meaning is on, for the labels offered and their checks. */
  word: LabelledWord;
  autoFocus?: boolean;
}) {
  const { config } = useData();
  const problems = meaningLabelProblems(config.labels, word, value.prefix);
  return <div className="edit-meaning-fields">
    <LabelSelect value={value.prefix} part={word.part} onChange={(prefix) => onChange({ ...value, prefix })} />
    <InputGroup
      className="edit-meaning-eng"
      value={value.eng}
      onValueChange={(eng) => onChange({ ...value, eng })}
      placeholder="English"
      autoFocus={autoFocus}
    />
    {problems.length > 0 && <div className="edit-meaning-problems">
      {problems.map((p) => <Tag key={p} intent="warning">
        {p}
      </Tag>)}
    </div>}
  </div>;
}
