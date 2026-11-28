import { Checkbox, FormGroup, H4, InputGroup, Tag } from "@blueprintjs/core";
import {
  FormRow,
  FullEntry,
  GeneratedField,
  useData,
  WordFields,
  WordFormProps,
  WordTransform,
} from "@rymiel/conlang-web-components";
import { useId } from "react";

import { NounInfo } from "components/nounComponents";
import { PronounInfo } from "components/pronounComponents";
import { VerbInfo } from "components/verbComponents";

import { FORM_NAMES, formsFromDirect, Irregular } from "./inflection";
import { markStress, Paradigm, paradigmOf, patternNames, separateRoot } from "./paradigm";

export function generatedFields(entry: FullEntry): readonly GeneratedField[] {
  return [["paradigm", entry.paradigm === null ? null : Paradigm[entry.paradigm]]];
}

export function EntryContent({ entry }: { entry: FullEntry }) {
  let table;
  if (entry.class === "?") {
    table = <Tag size="large" intent="danger">
      Invalid form
    </Tag>;
  } else if (entry.paradigm === Paradigm.Noun) {
    table = <NounInfo entry={entry} />;
  } else if (entry.paradigm === Paradigm.Verb) {
    table = <VerbInfo entry={entry} />;
  } else if (entry.paradigm === Paradigm.Pronoun) {
    table = <PronounInfo entry={entry} />;
  } else {
    return null;
  }

  return <>
    <H4>Inflection tables</H4>
    {table}
  </>;
}

export function HeaderDetails({ entry }: { entry: FullEntry }) {
  const names = patternNames(entry.paradigm, entry.class);
  if (names === null || entry.paradigm === null) return null;
  const paradigm = Paradigm[entry.paradigm].toLowerCase();
  return <p>
    Pattern {names[0]} {paradigm}
    <br />
    Old class {names[1]} {paradigm}
    <br />
    {names[2]}
  </p>;
}

function regularForms(lemma: string, part: string, paradigm: Paradigm, normalize: WordTransform): Irregular {
  if (separateRoot(lemma, paradigm) === null) {
    const empty = FORM_NAMES[paradigm].map(() => "");
    return { current: empty, old: empty };
  }
  const forms = formsFromDirect(lemma, markStress({ part }), paradigm, normalize);
  return { current: [...forms.cur], old: [...forms.old] };
}

export function WordForm({ value, onChange }: WordFormProps) {
  const { config } = useData();
  const id = useId();
  const paradigm = paradigmOf(value.part);
  const { irregular } = value;

  const setExceptional = (checked: boolean) =>
    onChange((d) => {
      const p = paradigmOf(d.part);
      return {
        ...d,
        irregular: checked && p !== null ? regularForms(d.lemma, d.part, p, config.normalize) : undefined,
      };
    });
  const setForm = (key: keyof Irregular, index: number, form: string) =>
    onChange((d) =>
      d.irregular === undefined
        ? d
        : { ...d, irregular: { ...d.irregular, [key]: d.irregular[key].map((f, i) => (i === index ? form : f)) } },
    );

  return <>
    <FormRow>
      <Checkbox
        checked={irregular !== undefined}
        disabled={paradigm === null && irregular === undefined}
        onChange={(e) => setExceptional(e.currentTarget.checked)}
        label="Exceptional"
      />
    </FormRow>
    {irregular !== undefined && paradigm !== null && <FormRow wide>
      <div className="exceptional-forms">
        {(["current", "old"] as const).map((key) => <div key={key}>
          {FORM_NAMES[paradigm].map((name, i) => {
            const label = key === "old" ? `old ${name}` : name;
            return <FormGroup
              key={name}
              label={label}
              labelFor={`${id}-${key}-${i}`}
              inline
              className="exceptional-form"
            >
              <InputGroup
                id={`${id}-${key}-${i}`}
                value={irregular[key][i] ?? ""}
                onValueChange={(form) => setForm(key, i, form)}
              />
            </FormGroup>;
          })}
        </div>)}
      </div>
    </FormRow>}
  </>;
}

export function draftProblems({ part, irregular }: WordFields): readonly string[] {
  if (irregular === undefined) return [];
  const paradigm = paradigmOf(part);
  if (paradigm === null) return ["This part can't be exceptional"];
  const count = FORM_NAMES[paradigm].length;
  if (irregular.current.length !== count || irregular.old.length !== count) {
    return ["The exceptional forms don't match the part"];
  }
  if ([...irregular.current, ...irregular.old].some((form) => form.trim() === "")) {
    return ["Every exceptional form needs filling in"];
  }
  return [];
}

export function onPartChange(draft: WordFields, from: string): WordFields {
  const changed = paradigmOf(draft.part) !== paradigmOf(from);
  return draft.irregular !== undefined && changed ? { ...draft, irregular: undefined } : draft;
}
