import { InputGroup } from "@blueprintjs/core";
import {
  EditField,
  EntryStatus,
  FullEntry,
  GeneratedField,
  NewWordExtra,
  Phonemic,
  uri,
  useData,
} from "@rymiel/conlang-web-components";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";

import { Modern, MODERN, readModern, showModern } from "./modern";

export function generatedFields(entry: FullEntry): readonly GeneratedField[] {
  return [["mod", Modern[entry.mod]]];
}

export const EXTRA_EDIT_FIELDS: readonly EditField[] = [
  { key: "modern", placeholder: "Fengrim ID", show: showModern, read: readModern },
];

export function entryStatus(entry: FullEntry): readonly EntryStatus[] {
  switch (entry.mod) {
    case Modern.YES:
      return [
        {
          icon: "link",
          intent: "success",
          title: "linked to modern word",
          label: "Go to modern entry",
          href: MODERN + uri`/id/${entry.modern}`,
        },
      ];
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
