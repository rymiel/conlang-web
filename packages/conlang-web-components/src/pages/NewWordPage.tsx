import { Button, ControlGroup, HTMLSelect, InputGroup } from "@blueprintjs/core";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { ApiMeaning, ApiWord } from "../apiTypes";
import { PendingLink, PendingLinks } from "../components/lineage";
import PendingFieldset from "../components/PendingFieldset";
import { Phonetic } from "../components/transcription";
import { Validity } from "../components/validity";
import { prefixSplit } from "../providers/dictionary";
import { useAction } from "../site/action";
import { useData, useSite } from "../site/context";
import { partName } from "../site/display";
import { ancestryOf } from "../site/lineage";
import { linkAncestor } from "../site/related";
import { showError } from "../site/toast";
import { LangConfigData } from "../site/types";
import { uri } from "../util";

function Editor({ lang }: { lang: LangConfigData }) {
  const { refresh } = useData();
  const { id, api, language, draftClass, transcriptionFlags, useNewWordExtra } = useSite();
  const [query, _] = useSearchParams();
  const navigate = useNavigate();
  const [lemma, setLemma] = useState(query.get("lemma") ?? "");
  const [part, setPart] = useState(query.get("part") ?? "");
  const [eng, setEng] = useState(query.get("eng") ?? "");
  const [gloss, setGloss] = useState(query.get("gloss") ?? "");
  const { fields, content, data: extraData } = useNewWordExtra(lemma, part);
  const [submitting, runSubmit] = useAction();
  const links: PendingLink[] = ancestryOf(id).flatMap((descent) => {
    const hash = query.get(descent.ancestor);
    return hash ? [{ descent, hash }] : [];
  });

  const submit = () =>
    runSubmit(async () => {
      const data = { lemma, part, gloss: gloss === "" ? undefined : gloss, ...extraData };
      const w = await api.lang<ApiWord>("/word", "POST", {}, data);
      for (const meaning of eng.split(";")) {
        const [prefix, text] = prefixSplit(meaning.trim());
        await api.lang<ApiMeaning>("/meaning", "POST", { to: w.hash }, { eng: text, prefix });
      }
      for (const { descent, hash } of links) {
        await linkAncestor(descent, hash, w.hash).catch(showError);
      }
      await refresh();
      navigate(uri`/edit/${w.hash}`);
    });

  return <div className="page-content">
    <PendingFieldset pending={submitting}>
      <p>Creating new entry.</p>
      <ControlGroup vertical className="fit-width">
        <InputGroup onValueChange={setLemma} placeholder={language} defaultValue={lemma} />
        <HTMLSelect
          onChange={(e) => {
            setPart(e.currentTarget.value);
          }}
          defaultValue={part}
          fill
        >
          <option value="">Part</option>
          {Object.keys(lang.parts).map((k) => <option key={k} value={k}>
            {partName(lang.parts, k, draftClass(lemma, k))}
          </option>)}
        </HTMLSelect>
        <InputGroup onValueChange={setEng} placeholder="Translation" defaultValue={eng} />
        <InputGroup onValueChange={setGloss} placeholder="Gloss" defaultValue={gloss} />
        {fields}
        <PendingLinks links={links} />
        <span>
          <Phonetic>{lang.phonetic(lemma, transcriptionFlags({ lemma, part }))}</Phonetic>
        </span>
        {lemma !== "" && <span>
          <Validity lemma={lemma} part={part} />
        </span>}
        <Button fill intent="success" text="Submit" onClick={submit} loading={submitting} />
      </ControlGroup>
      {content}
    </PendingFieldset>
  </div>;
}

export default function NewWordPage() {
  const { config: lang } = useData();

  return <div className="page-content">
    <Editor lang={lang} />
  </div>;
}
