import { Button, ControlGroup, HTMLSelect, InputGroup, NonIdealState, Spinner, SpinnerSize } from "@blueprintjs/core";
import { ApiMeaning, ApiWord, uri, User, useTitle } from "conlang-web-components";
import { useContext, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { Dictionary } from "providers/dictionary";
import { LangConfig, LangConfigData } from "providers/langConfig";
import { API, LANGUAGE } from "api";

function Editor({ lang }: { lang: LangConfigData }) {
  const dict = useContext(Dictionary);
  const [query, _] = useSearchParams();
  const navigate = useNavigate();
  const [sol, setSol] = useState("");
  const [extra, setExtra] = useState("");
  const [eng, setEng] = useState("");
  const [fid, setFid] = useState(query.get("fid") ?? "");
  console.log(query);

  const submit = async () => {
    const data = { sol, extra, ex: fid === "" ? undefined : fid };
    const w = await API.lang<ApiWord>("/word", "POST", {}, data);
    const meanings = eng
      .split(";")
      .map((m) => API.lang<ApiMeaning>("/meaning", "POST", { to: w.hash }, { eng: m.trim() }));
    await Promise.all(meanings);
    dict.refresh();
    navigate(uri`/edit/${w.hash}`);
  };

  return <div className="inter">
    <p>Creating new entry.</p>
    <ControlGroup vertical className="fit-width">
      <InputGroup onValueChange={setSol} placeholder={LANGUAGE} />
      <HTMLSelect
        onChange={(e) => {
          setExtra(e.currentTarget.value);
        }}
        defaultValue={""}
        fill
      >
        <option value="">Extra</option>
        {Object.entries(lang.parts).map(([k, v]) => {
          return <option key={k} value={k}>
            {v}
          </option>;
        })}
      </HTMLSelect>
      <InputGroup onValueChange={setEng} placeholder="Translation" />
      <InputGroup onValueChange={setFid} placeholder="Fengrim ID" defaultValue={fid} />
      <span>{lang.syllable.ipa(sol)}</span>
      <span>{lang.ipa(sol)}</span>
      <Button fill intent="success" text="Submit" onClick={submit} />
    </ControlGroup>
  </div>;
}

export default function NewWordPage() {
  const { user } = useContext(User);
  const lang = useContext(LangConfig);
  useTitle("New");

  if (!user) {
    return <NonIdealState icon="error" title="You cannot access this page" />;
  } else if (lang === null) {
    return <NonIdealState icon={<Spinner size={SpinnerSize.LARGE} />} />;
  } else {
    return <div className="inter">
      <Editor lang={lang} />
    </div>;
  }
}
