import { Code, Dialog, DialogBody, HTMLTable, Tag } from "@blueprintjs/core";
import { Abbr, Pronunciation, useData, zip } from "@rymiel/conlang-web-components";
import { useState } from "react";

import { NounTable } from "components/nounComponents";
import { DisplayWord, usePopulateDualInfo } from "lang/display";
import { FORM_NAMES, formsFromDirect, formsFromEntry, InflectableEntry, partNormalize } from "lang/inflection";
import { Paradigm } from "lang/paradigm";

function VerbTableEntry({ word }: { word: DisplayWord }) {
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

function GerundTableEntry({ word, part }: { word: DisplayWord; part: string }) {
  const [isOpen, setOpen] = useState(false);
  const { config } = useData();
  let forms;
  try {
    forms = formsFromDirect(word.form, Paradigm.Noun, partNormalize(config, part));
  } catch (err) {
    console.error(err);

    return <td>
      <Tag size="large" intent="danger">
        Gerund entry for <Code>{word.form}</Code> failed to render
      </Tag>
    </td>;
  }

  return <td>
    <span className="dual-script">
      <a onClick={() => setOpen(true)}>
        <i>{word.form}</i>
      </a>
      <span lang="x-sol">{word.script}</span>
    </span>
    <p>
      <Pronunciation phonemic={word.phonemic} phonetic={word.phonetic} />
    </p>
    <Dialog
      isOpen={isOpen}
      onClose={() => setOpen(false)}
      title={
        <>
          Noun forms of gerund <i>{word.form}</i>
        </>
      }
    >
      <DialogBody>
        <NounTable forms={forms.cur} part={part} old={false} />
      </DialogBody>
    </Dialog>
  </td>;
}

export function VerbTable({ forms, part, old }: { forms: readonly string[]; part: string; old: boolean }) {
  const populate = usePopulateDualInfo(part);
  const infos = forms.map((i) => populate(i));
  const map = zip(FORM_NAMES[Paradigm.Verb], infos);

  return <>
    <HTMLTable compact bordered className="inflection">
      <tbody>
        <tr>
          <td>{old ? "1st infinitive" : "infinitive"}</td>
          <VerbTableEntry word={map["inf"]} />
          <td>imperative</td>
          <VerbTableEntry word={map["imp"]} />
        </tr>
        <tr>
          <td>{old ? "2nd infinitive" : "gerund"}</td>
          {/* NOTE: old form didn't have a gerund */}
          {old ? <VerbTableEntry word={map["ger"]} /> : <GerundTableEntry word={map["ger"]} part={part} />}
          <td></td>
          <td></td>
        </tr>
      </tbody>
    </HTMLTable>
    <HTMLTable compact bordered className="inflection">
      <thead>
        <tr>
          <th colSpan={2} className="inflection-divider"></th>
          <th>non-past</th>
          <th>past</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td className="inflection-label">
            <Abbr>SG</Abbr>
          </td>
          <td className="inflection-divider">
            <Abbr>1</Abbr>
          </td>
          <VerbTableEntry word={map["1sg_prs"]} />
          <VerbTableEntry word={map["1sg_pst"]} />
        </tr>
        <tr>
          <th></th>
          <td className="inflection-divider">
            <Abbr>2</Abbr>
          </td>
          <VerbTableEntry word={map["2sg_prs"]} />
          <VerbTableEntry word={map["2sg_pst"]} />
        </tr>
        <tr>
          <th></th>
          <td className="inflection-divider">
            <Abbr>3</Abbr>
          </td>
          <VerbTableEntry word={map["3sg_prs"]} />
          <VerbTableEntry word={map["3sg_pst"]} />
        </tr>
        <tr>
          <td className="inflection-label">
            <Abbr>PL</Abbr>
          </td>
          <td className="inflection-divider">
            <Abbr>1</Abbr>
          </td>
          <VerbTableEntry word={map["1pl_prs"]} />
          <VerbTableEntry word={map["1pl_pst"]} />
        </tr>
        <tr>
          <th></th>
          <td className="inflection-divider">
            <Abbr>2</Abbr>
          </td>
          <VerbTableEntry word={map["2pl_prs"]} />
          <VerbTableEntry word={map["2pl_pst"]} />
        </tr>
        <tr>
          <th></th>
          <td className="inflection-divider">
            <Abbr>3</Abbr>
          </td>
          <VerbTableEntry word={map["3pl_prs"]} />
          <VerbTableEntry word={map["3pl_pst"]} />
        </tr>
      </tbody>
    </HTMLTable>
  </>;
}

export function VerbInfo({ entry }: { entry: InflectableEntry }) {
  const { config } = useData();
  const forms = formsFromEntry(entry, Paradigm.Verb, partNormalize(config, entry.part));

  return <>
    <VerbTable forms={forms.cur} part={entry.part} old={false} />
    <details>
      <summary>Old forms for this verb</summary>
      <VerbTable forms={forms.old} part={entry.part} old={true} />
    </details>
  </>;
}
