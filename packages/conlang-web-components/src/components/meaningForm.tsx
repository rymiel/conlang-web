import { InputGroup } from "@blueprintjs/core";

import { MeaningFields } from "../site/types";

export function canSaveMeaning(draft: MeaningFields): boolean {
  return draft.eng.trim() !== "";
}

/** Controlled inputs for a meaning's own fields. */
export function MeaningForm({
  value,
  onChange,
  autoFocus = false,
}: {
  value: MeaningFields;
  onChange: (value: MeaningFields) => void;
  autoFocus?: boolean;
}) {
  return <div className="edit-meaning-fields">
    <InputGroup
      className="edit-meaning-prefix"
      value={value.prefix ?? ""}
      onValueChange={(prefix) => onChange({ ...value, prefix: prefix === "" ? undefined : prefix })}
      placeholder="Prefix"
    />
    <InputGroup
      className="edit-meaning-eng"
      value={value.eng}
      onValueChange={(eng) => onChange({ ...value, eng })}
      placeholder="English"
      autoFocus={autoFocus}
    />
  </div>;
}
