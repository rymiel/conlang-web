import { InputGroup } from "@blueprintjs/core";
import {
  EntryStatus,
  FormRow,
  FullEntry,
  GeneratedField,
  LangWordFields,
  NewWordExtra,
  Phonemic,
  RelatedWordField,
  useData,
  WordFormProps,
} from "@rymiel/conlang-web-components";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";

import { Modern, readModern } from "./modern";

export function generatedFields(entry: FullEntry): readonly GeneratedField[] {
  return [["mod", Modern[entry.mod]]];
}

export function WordForm({ value, onChange, entry }: WordFormProps) {
  return <FormRow label="Fengrim word">
    <RelatedWordField
      language="fengrim"
      field="modern"
      hash={entry.hash}
      value={value.modern}
      onChange={(modern) => onChange((d) => ({ ...d, modern }))}
    />
  </FormRow>;
}

export function queryFields(query: URLSearchParams): Partial<LangWordFields> {
  const fid = query.get("fid");
  return fid === null ? {} : { modern: fid };
}

export function entryStatus(entry: FullEntry): readonly EntryStatus[] {
  switch (entry.mod) {
    case Modern.YES:
      return [{ icon: "link", intent: "success", title: "linked to modern word", label: "Linked to modern word" }];
    case Modern.NO:
      return [{ icon: "unlink", intent: "warning", title: "no modern equivalent", label: "No modern equivalent" }];
    case Modern.UNKNOWN:
      return [
        { icon: "help", intent: "danger", title: "unknown modern equivalency", label: "Modern equivalency undefined" },
      ];
  }
}

export function useNewWordExtra(lemma: string, _part: string): NewWordExtra {
  const { config: lang } = useData();
  const [query, _] = useSearchParams();
  const [fid, setFid] = useState(query.get("fid") ?? "");

  return {
    fields: <>
      <InputGroup onValueChange={setFid} placeholder="Fengrim ID" defaultValue={fid} />
      <span>
        <Phonemic>{lang.phonemic(lemma)}</Phonemic>
      </span>
    </>,
    data: { modern: readModern(fid) },
  };
}
