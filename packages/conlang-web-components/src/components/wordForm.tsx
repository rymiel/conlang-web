import { Checkbox, HTMLSelect, InputGroup, Tag } from "@blueprintjs/core";
import { Dispatch, memo, PropsWithChildren, ReactNode, SetStateAction, useId } from "react";

import { ApiWord } from "../apiTypes";
import { partName } from "../config";
import { useData, useSite } from "../site/context";
import { StatusTags, WordLinks } from "../site/display";
import { Entry, LangConfigData, Site, WordFields } from "../site/types";
import { uri } from "../util";
import { Validity } from "./validity";
import { Transcriptions } from "./wordView";

/** The stored fields this form edits for every language. */
export const WORD_FORM_KEYS: readonly string[] = ["lemma", "part", "gloss", "obsolete"];

export function canSaveWord(site: Site, draft: WordFields): boolean {
  return draft.lemma.trim() !== "" && draft.part !== "" && site.draftProblems(draft).length === 0;
}

/** The entry the draft would make: on top of `entry` when editing one, otherwise with a placeholder hash. */
function previewEntry(site: Site, lang: LangConfigData, draft: WordFields, entry?: Entry): Entry {
  const stored: ApiWord = {
    hash: entry?.hash ?? "",
    created_at: entry?.created_at ?? "",
    updated_at: entry?.updated_at ?? "",
    meanings: entry?.stored.meanings ?? [],
    sections: entry?.stored.sections ?? [],
    ...draft,
  };
  return {
    ...stored,
    ...site.deriveEntry(lang, stored),
    link: entry?.link ?? "",
    anchor: entry?.anchor ?? "",
    index: entry?.index ?? 0,
    stored,
    meanings: entry?.meanings ?? [],
    sections: entry?.sections ?? [],
  };
}

/** A row of the word form: a label and its control, or with no label, a line under the controls. */
export function FormRow({
  label,
  htmlFor,
  wide = false,
  children,
}: PropsWithChildren<{ label?: ReactNode; htmlFor?: string; wide?: boolean }>) {
  if (wide) return <div className="word-form-wide">{children}</div>;
  if (label === undefined) return <div className="word-form-under">{children}</div>;
  return <>
    {htmlFor === undefined ? (
      <span className="word-form-label">{label}</span>
    ) : (
      <label className="word-form-label" htmlFor={htmlFor}>
        {label}
      </label>
    )}
    <div>{children}</div>
  </>;
}

function Homonyms({ lemma, hash }: { lemma: string; hash?: string }) {
  const { entries, config } = useData();
  const homonyms = entries.filter((e) => e.lemma === lemma && e.hash !== hash);
  if (homonyms.length === 0) return null;
  return <FormRow>
    Homonyms:{" "}
    <WordLinks
      entries={homonyms}
      to={(e) => uri`/edit/${e.hash}`}
      after={(e) => ` (${partName(config.parts, e.part, e.class)})`}
    />
  </FormRow>;
}

/** Controlled form for a word's own fields, with a preview of what they derive. */
export const WordForm = memo(function WordForm({
  value,
  onChange,
  entry,
}: {
  value: WordFields;
  onChange: Dispatch<SetStateAction<WordFields>>;
  /** The entry being edited, if any. */
  entry?: Entry;
}) {
  const site = useSite();
  const { language, tag, onPartChange, draftProblems, WordForm: SiteWordForm, HeaderDetails, EntryContent } = site;
  const { config } = useData();
  const id = useId();
  const { lemma, part } = value;
  const preview = previewEntry(site, config, value, entry);
  const problems = draftProblems(value);

  const keys = Object.keys(config.parts);
  if (part !== "" && !keys.includes(part)) keys.unshift(part);
  const parts = keys.map((k) => {
    const draft = onPartChange({ ...value, part: k }, part);
    return [k, partName(config.parts, k, previewEntry(site, config, draft, entry).class)] as const;
  });

  const set = (patch: Partial<WordFields>) => onChange((d) => ({ ...d, ...patch }));
  const setPart = (k: string) => onChange((d) => onPartChange({ ...d, part: k }, d.part));

  return <div className="word-form">
    <div className="word-form-fields">
      <FormRow label="Lemma" htmlFor={`${id}-lemma`}>
        <InputGroup
          id={`${id}-lemma`}
          value={lemma}
          onValueChange={(lemma) => set({ lemma })}
          placeholder={language}
          autoFocus
        />
      </FormRow>
      {lemma !== "" && <FormRow>
        <span className="word-pronunciation">
          <i>{preview.disp}</i>
        </span>
        {preview.script !== undefined && <bdi className="word-pronunciation" lang={tag}>
          {preview.script}
        </bdi>}
        <Transcriptions entry={preview} />
      </FormRow>}
      {lemma !== "" && <Homonyms lemma={lemma} hash={entry?.hash} />}
      <FormRow label="Part" htmlFor={`${id}-part`}>
        <HTMLSelect id={`${id}-part`} value={part} onChange={(e) => setPart(e.currentTarget.value)} fill>
          {part === "" && <option value="" disabled>
            Part…
          </option>}
          {parts.map(([k, name]) => <option key={k} value={k}>
            {name}
          </option>)}
        </HTMLSelect>
      </FormRow>
      <FormRow label="Gloss" htmlFor={`${id}-gloss`}>
        <InputGroup
          id={`${id}-gloss`}
          value={value.gloss ?? ""}
          onValueChange={(gloss) => set({ gloss: gloss === "" ? undefined : gloss })}
        />
      </FormRow>
      <SiteWordForm value={value} onChange={onChange} entry={preview} />
      <FormRow>
        <Checkbox
          checked={value.obsolete === true}
          onChange={(e) => set({ obsolete: e.currentTarget.checked ? true : undefined })}
          label="Obsolete"
        />
      </FormRow>
    </div>
    {(lemma !== "" || problems.length > 0) && <div className="word-form-tags">
      {problems.map((p) => <Tag key={p} size="large" intent="warning">
        {p}
      </Tag>)}
      {lemma !== "" && <>
        <Validity lemma={lemma} part={part} />
        <StatusTags entry={preview} />
      </>}
    </div>}
    {lemma !== "" && <>
      <HeaderDetails entry={preview} />
      <EntryContent entry={preview} />
    </>}
  </div>;
});
