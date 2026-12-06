import { Dialog, DialogBody, HTMLTable, Tag } from "@blueprintjs/core";
import { Abbr, Pronunciation, useData, zip } from "@rymiel/conlang-web-components";
import { useState } from "react";

import { DisplayWord, usePopulateDualInfo } from "lang/display";
import {
  FORM_NAMES,
  formsFromEntry,
  InflectableEntry,
  partNormalize,
  POSS_FORMS,
  POSS_SUFFIXES,
} from "lang/inflection";
import { hasPossessives, Paradigm } from "lang/paradigm";

function PossTableEntry({ word }: { word: DisplayWord }) {
  return <td>
    <span className="dual-script">
      <i>{word.form}</i>
      <span lang="x-sol">{word.script}</span>
    </span>
    <p>
      <Pronunciation phonemic={word.phonemic} phonetic={word.phonetic} />
    </p>
  </td>;
}

function NounTableEntry({ word, part, old }: { word: DisplayWord; part: string; old: boolean }) {
  const [isOpen, setOpen] = useState(false);
  const populate = usePopulateDualInfo(part);
  const { config } = useData();
  const possessives = hasPossessives(part);
  const normalize = partNormalize(config, part);

  const key = old ? "old" : "cur";
  const map = zip(
    POSS_FORMS[key],
    POSS_SUFFIXES[key].map((suffix) => populate(normalize(`${word.form}${suffix}`))),
  );

  return <td>
    <span className="dual-script">
      {possessives ? (
        <a onClick={() => setOpen(true)}>
          <i>{word.form}</i>
        </a>
      ) : (
        <i>{word.form}</i>
      )}
      <span lang="x-sol">{word.script}</span>
    </span>
    <p>
      <Pronunciation phonemic={word.phonemic} phonetic={word.phonetic} />
    </p>
    {possessives && <Dialog
      isOpen={isOpen}
      onClose={() => setOpen(false)}
      title={
        <>
          Possessive forms of <i>{word.form}</i> {old && <Tag intent="warning">old forms</Tag>}
        </>
      }
    >
      <DialogBody>
        <HTMLTable compact striped className="inflection">
          <tbody>
            {Object.entries(map).map(([name, form]) => <tr key={name}>
              <td>
                <Abbr>{name}</Abbr>
              </td>
              <PossTableEntry word={form} />
            </tr>)}
          </tbody>
        </HTMLTable>
      </DialogBody>
    </Dialog>}
  </td>;
}

export function NounTable({ forms, part, old }: { forms: readonly string[]; part: string; old: boolean }) {
  const populate = usePopulateDualInfo(part);
  const infos = forms.map((i) => populate(i));
  const map = zip(FORM_NAMES[Paradigm.Noun], infos);

  return <HTMLTable compact bordered className="inflection">
    <thead>
      <tr>
        <th className="inflection-divider"></th>
        <th>
          <Abbr>SG</Abbr>
        </th>
        <th>
          <Abbr>PL</Abbr>
        </th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td className="inflection-label inflection-divider">
          <Abbr>NOM</Abbr>
        </td>
        <NounTableEntry word={map.nom_sg} part={part} old={old} />
        <NounTableEntry word={map.nom_pl} part={part} old={old} />
      </tr>
      <tr>
        <td className="inflection-label inflection-divider">
          <Abbr>ACC</Abbr>
        </td>
        <NounTableEntry word={map.acc_sg} part={part} old={old} />
        <NounTableEntry word={map.acc_pl} part={part} old={old} />
      </tr>
      <tr>
        <td className="inflection-label inflection-divider">
          <Abbr>GEN</Abbr>
        </td>
        <NounTableEntry word={map.gen_sg} part={part} old={old} />
        <NounTableEntry word={map.gen_pl} part={part} old={old} />
      </tr>
    </tbody>
  </HTMLTable>;
}

export function NounInfo({ entry }: { entry: InflectableEntry }) {
  const { config } = useData();
  const forms = formsFromEntry(entry, Paradigm.Noun, partNormalize(config, entry.part));

  return <>
    <NounTable forms={forms.cur} part={entry.part} old={false} />
    <details>
      <summary>Old forms for this noun</summary>
      <NounTable forms={forms.old} part={entry.part} old={true} />
    </details>
  </>;
}
