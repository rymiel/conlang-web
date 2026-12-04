import {
  descentState,
  Entry,
  EntryStatus,
  FormRow,
  RelatedWordField,
  WordFields,
  WordFormProps,
} from "@rymiel/conlang-web-components";

import { useEntryPoint } from "./descent";

export function WordForm({ value, onChange, entry }: WordFormProps) {
  const romanize = useEntryPoint("romanize");
  return <FormRow label="Fengrim word">
    <RelatedWordField
      language="fengrim"
      hash={entry.hash}
      value={value.descendants?.fengrim}
      predicted={romanize(value.lemma)}
      onChange={(fengrim) => onChange((d) => ({ ...d, descendants: { ...d.descendants, fengrim } }))}
    />
  </FormRow>;
}

export function queryFields(query: URLSearchParams): Partial<WordFields> {
  const fid = query.get("fid");
  return fid === null ? {} : { descendants: { fengrim: { word: fid } } };
}

export function entryStatus(entry: Entry): readonly EntryStatus[] {
  switch (descentState(entry.stored, "fengrim")) {
    case "linked":
      return [{ icon: "link", intent: "success", title: "linked to Fengrim word", label: "Linked to Fengrim word" }];
    case "irregular":
      return [
        {
          icon: "flow-branch",
          intent: "primary",
          title: "irregularly linked to Fengrim word",
          label: "Linked to Fengrim word, irregularly",
        },
      ];
    case "none":
      return [{ icon: "unlink", intent: "warning", title: "no Fengrim descendant", label: "No Fengrim descendant" }];
    case "unknown":
      return [
        { icon: "help", intent: "danger", title: "unknown Fengrim descendant", label: "Fengrim descendant unknown" },
      ];
  }
}
