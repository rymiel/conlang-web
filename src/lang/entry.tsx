import { InputGroup } from "@blueprintjs/core";
import { uri } from "conlang-web-components";
import { useContext, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { EditField, EntryStatus, GeneratedField, NewWordExtra } from "common/types";
import { FullEntry } from "providers/dictionary";
import { LangConfig } from "providers/langConfig";

import { Modern, MODERN } from "./modern";

export function generatedFields(entry: FullEntry): readonly GeneratedField[] {
  return [["mod", Modern[entry.mod]]];
}

export const EXTRA_EDIT_FIELDS: readonly EditField[] = [["ex", "Fengrim ID"]];

export function entryStatus(entry: FullEntry): readonly EntryStatus[] {
  switch (entry.mod) {
    case Modern.YES:
      return [
        {
          icon: "link",
          intent: "success",
          title: "linked to modern word",
          label: "Go to modern entry",
          href: MODERN + uri`/id/${entry.ex}`,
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

export function EntryContent(_props: { entry: FullEntry }) {
  return null;
}

export function draftClass(_sol: string, _extra: string): string | null {
  return null;
}

export function useNewWordExtra(sol: string, _extra: string): NewWordExtra {
  const lang = useContext(LangConfig);
  const [query, _] = useSearchParams();
  const [fid, setFid] = useState(query.get("fid") ?? "");

  return {
    fields: <>
      <InputGroup onValueChange={setFid} placeholder="Fengrim ID" defaultValue={fid} />
      <span>{lang?.syllable.ipa(sol)}</span>
    </>,
    data: { ex: fid === "" ? undefined : fid },
  };
}
