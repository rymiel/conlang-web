import { HTMLTable } from "@blueprintjs/core";
import { Abbr, Pronunciation, useData, zip } from "@rymiel/conlang-web-components";

import { DisplayWord, usePopulateDualInfo } from "lang/display";
import { FORM_NAMES, formsFromEntry, InflectableEntry } from "lang/inflection";
import { Paradigm } from "lang/paradigm";

function PronounTableEntry({ word }: { word: DisplayWord }) {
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

function PronounTable({ forms }: { forms: readonly string[] }) {
  const populate = usePopulateDualInfo();
  const infos = forms.map((i) => populate(i));
  const map = zip(FORM_NAMES[Paradigm.Pronoun], infos);

  return <HTMLTable compact bordered className="inflection">
    <tbody>
      <tr>
        <td className="inflection-label inflection-divider">
          <Abbr>NOM</Abbr>
        </td>
        <PronounTableEntry word={map.nom} />
      </tr>
      <tr>
        <td className="inflection-label inflection-divider">
          <Abbr>ACC</Abbr>
        </td>
        <PronounTableEntry word={map.acc} />
      </tr>
      <tr>
        <td className="inflection-label inflection-divider">
          <Abbr>GEN</Abbr>
        </td>
        <PronounTableEntry word={map.gen} />
      </tr>
    </tbody>
  </HTMLTable>;
}

export function PronounInfo({ entry }: { entry: InflectableEntry }) {
  const { config } = useData();
  const [forms] = formsFromEntry(entry, Paradigm.Pronoun, config.transform("normalize"));

  return <>
    <PronounTable forms={forms.cur} />
    <details>
      <summary>Old forms for this pronoun</summary>
      <PronounTable forms={forms.old} />
    </details>
  </>;
}
