import { Checkbox, Classes, FormGroup, H4, InputGroup, Tag } from "@blueprintjs/core";
import { FullEntry, GeneratedField, NewWordExtra } from "@rymiel/conlang-web-components";
import { useState } from "react";

import { NounInfo } from "components/nounComponents";
import { PronounInfo } from "components/pronounComponents";
import { VerbInfo } from "components/verbComponents";

import { FORM_NAMES, InflectableEntry } from "./inflection";
import { determinePattern, Paradigm, paradigmOf, patternNames, separateRoot } from "./paradigm";

export function generatedFields(entry: FullEntry): readonly GeneratedField[] {
  return [["paradigm", entry.paradigm === null ? null : Paradigm[entry.paradigm]]];
}

export function EntryContent({ entry }: { entry: FullEntry }) {
  let table;
  if (entry.paradigm === Paradigm.Noun) {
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

export function draftClass(lemma: string, part: string): string | null {
  return determinePattern(lemma, paradigmOf(part));
}

export function useNewWordExtra(lemma: string, part: string): NewWordExtra {
  const [showEx, setShowEx] = useState(false);
  const [edited, setEdited] = useState<{ paradigm: Paradigm; forms: string[] } | null>(null);
  const paradigm = paradigmOf(part);
  const exForms =
    !showEx || paradigm === null
      ? []
      : edited?.paradigm === paradigm
        ? edited.forms
        : Array<string>(FORM_NAMES[paradigm].length * 2).fill("");
  const setForm = (index: number, value: string) => {
    if (paradigm === null) return;
    setEdited({ paradigm, forms: exForms.map((f, fi) => (fi === index ? value : f)) });
  };
  const pattern = determinePattern(lemma, paradigm);
  const names = patternNames(paradigm, pattern);

  const half = exForms.length / 2;
  const irregular = exForms.some((w) => w.length === 0)
    ? undefined
    : { current: exForms.slice(0, half), old: exForms.slice(half) };
  const entry: InflectableEntry = { paradigm, part, lemma, irregular };
  const valid =
    (paradigm === null ? false : separateRoot(lemma, paradigm) !== null) ||
    (exForms.length > 0 && exForms.every((w) => w.length !== 0));

  const content = <>
    {names !== null && paradigm !== null && <p>
      Pattern {names[0]} {Paradigm[paradigm].toLowerCase()}
      <br />
      Old class {names[1]} {Paradigm[paradigm].toLowerCase()}
      <br />
      {names[2]}
    </p>}
    {showEx && paradigm === null && <p className={Classes.TEXT_MUTED}>
      <i>This part can't be exceptional.</i>
    </p>}
    {showEx && paradigm !== null && <div className="exceptional-forms">
      <div>
        {FORM_NAMES[paradigm].map((i, j) => <FormGroup key={i} label={i} inline className="exceptional-form">
          <InputGroup placeholder={i} onValueChange={(v) => setForm(j, v)} />
        </FormGroup>)}
      </div>
      <div>
        {FORM_NAMES[paradigm].map((i, j) => <FormGroup key={i} label={`old ${i}`} inline className="exceptional-form">
          <InputGroup placeholder={`old ${i}`} onValueChange={(v) => setForm(j + FORM_NAMES[paradigm].length, v)} />
        </FormGroup>)}
      </div>
    </div>}
    {valid && paradigm === Paradigm.Noun && <NounInfo entry={entry} />}
    {valid && paradigm === Paradigm.Verb && <VerbInfo entry={entry} />}
    {valid && paradigm === Paradigm.Pronoun && <PronounInfo entry={entry} />}
    {!valid && paradigm !== null && <Tag size="large" intent="danger">
      Invalid form
    </Tag>}
  </>;

  return {
    fields: <Checkbox
      onChange={(e) => {
        setShowEx(e.currentTarget.checked);
        setEdited(null);
      }}
      label="Exceptional"
    />,
    content,
    data: { irregular },
  };
}
