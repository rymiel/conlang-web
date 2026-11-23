import { Button, ControlGroup, Divider, NumericInput, Tag } from "@blueprintjs/core";
import { useMemo, useState } from "react";

import { Phonetic } from "../components/transcription";
import { GenerationInstance } from "../lang/generation";
import { useData } from "../site/context";
import { LangConfigData } from "../site/types";
import { useValidate } from "../site/validation";

function Content({ phonetic, generation }: { phonetic: LangConfigData["phonetic"]; generation: GenerationInstance }) {
  const validate = useValidate();
  const [sylls, setSylls] = useState(1);
  const [history, setHistory] = useState(() => [generation.generateWord(1)]);
  const [current, setCurrent] = useState(history[0]);
  const isValid = useMemo(() => {
    try {
      return validate([{ key: current, label: `"${current}"`, word: current }]).length === 0;
    } catch {
      return null;
    }
  }, [current, validate]);

  const generate = (s: number) => {
    const word = generation.generateWord(s);
    setCurrent(word);
    setHistory((h) => [word, ...h]);
  };
  const changeSylls = (s: number) => {
    setSylls(s);
    generate(s);
  };

  return <div>
    <ControlGroup vertical className="fit-width">
      <NumericInput onValueChange={changeSylls} value={sylls} min={1} />
      <Button intent="primary" text="Generate" onClick={() => generate(sylls)} />
    </ControlGroup>
    <Divider />
    <p>{current}</p>
    <p>
      <Phonetic>{phonetic(current, { nostress: true })}</Phonetic>
    </p>
    <p>
      {isValid === null ? (
        <Tag intent="warning">Couldn't check validity</Tag>
      ) : isValid ? (
        <Tag intent="success">Valid</Tag>
      ) : (
        <Tag intent="danger">Invalid</Tag>
      )}
    </p>
    <Divider />
    <ul>
      {history.map((i, j) => <li key={j} onClick={() => setCurrent(i)}>
        {i}
      </li>)}
    </ul>
  </div>;
}

export default function GeneratePage() {
  const { config } = useData();

  return <div className="page-content">
    <Content phonetic={config.phonetic} generation={config.generation} />
  </div>;
}
