import { Checkbox, HTMLSelect, InputGroup } from "@blueprintjs/core";
import { Dispatch, Fragment, SetStateAction, useId } from "react";

import { ApiWord } from "../apiTypes";
import { useData, useSite } from "../site/context";
import { partName } from "../site/display";
import { EditField } from "../site/types";
import { Phonemic, Phonetic } from "./transcription";
import { Validity } from "./validity";

export interface WordDraft {
  readonly lemma: string;
  readonly part: string;
  readonly gloss: string;
  readonly obsolete: boolean;
  /** The text of each of the site's `extraEditFields`, in order. */
  readonly extra: readonly string[];
}

function showText(value: unknown): string {
  return value === undefined || value === null ? "" : String(value);
}

function readText(text: string): string | undefined {
  return text === "" ? undefined : text;
}

export function wordDraft(word: ApiWord, fields: readonly EditField[]): WordDraft {
  const stored = word as unknown as Readonly<Record<string, unknown>>;
  return {
    lemma: word.lemma,
    part: word.part,
    gloss: word.gloss ?? "",
    obsolete: word.obsolete === true,
    extra: fields.map((f) => (f.show ?? showText)(stored[f.key])),
  };
}

/** The stored fields the draft sets. */
export function draftFields(draft: WordDraft, fields: readonly EditField[]): Record<string, unknown> {
  return {
    lemma: draft.lemma,
    part: draft.part,
    gloss: readText(draft.gloss),
    obsolete: draft.obsolete ? true : undefined,
    ...Object.fromEntries(fields.map((f, i) => [f.key, (f.read ?? readText)(draft.extra[i])])),
  };
}

export function sameDraft(a: WordDraft, b: WordDraft): boolean {
  return (
    a.lemma === b.lemma &&
    a.part === b.part &&
    a.gloss === b.gloss &&
    a.obsolete === b.obsolete &&
    a.extra.length === b.extra.length &&
    a.extra.every((text, i) => text === b.extra[i])
  );
}

/** Controlled form for a word's own fields. */
export function WordForm({ value, onChange }: { value: WordDraft; onChange: Dispatch<SetStateAction<WordDraft>> }) {
  const { language, transcriptionFlags, draftClass, extraEditFields } = useSite();
  const { config } = useData();
  const id = useId();
  const { lemma, part } = value;
  const flags = transcriptionFlags({ lemma, part });
  const parts = Object.keys(config.parts);
  if (!parts.includes(part)) parts.unshift(part);

  const set = (patch: Partial<WordDraft>) => onChange((d) => ({ ...d, ...patch }));
  const setExtra = (index: number, text: string) =>
    onChange((d) => ({ ...d, extra: d.extra.map((old, i) => (i === index ? text : old)) }));

  return <div className="word-form">
    <div className="word-form-fields">
      <label htmlFor={`${id}-lemma`}>Lemma</label>
      <InputGroup
        id={`${id}-lemma`}
        value={lemma}
        onValueChange={(lemma) => set({ lemma })}
        placeholder={language}
        autoFocus
      />
      {lemma !== "" && <div className="word-form-wide">
        <span className="word-pronunciation">
          <Phonemic>{config.phonemic(lemma, flags)}</Phonemic>
        </span>
        <span className="word-pronunciation">
          <Phonetic>{config.phonetic(lemma, flags)}</Phonetic>
        </span>
      </div>}
      <label htmlFor={`${id}-part`}>Part</label>
      <HTMLSelect id={`${id}-part`} value={part} onChange={(e) => set({ part: e.currentTarget.value })} fill>
        {parts.map((k) => <option key={k} value={k}>
          {partName(config.parts, k, draftClass(lemma, k))}
        </option>)}
      </HTMLSelect>
      <label htmlFor={`${id}-gloss`}>Gloss</label>
      <InputGroup id={`${id}-gloss`} value={value.gloss} onValueChange={(gloss) => set({ gloss })} />
      {extraEditFields.map(({ key, placeholder }, i) => <Fragment key={key}>
        <label htmlFor={`${id}-${key}`}>{placeholder}</label>
        <InputGroup id={`${id}-${key}`} value={value.extra[i]} onValueChange={(text) => setExtra(i, text)} />
      </Fragment>)}
      <Checkbox
        className="word-form-wide"
        checked={value.obsolete}
        onChange={(e) => set({ obsolete: e.currentTarget.checked })}
        label="Obsolete"
      />
    </div>
    {lemma !== "" && <div>
      <Validity lemma={lemma} part={part} />
    </div>}
  </div>;
}
