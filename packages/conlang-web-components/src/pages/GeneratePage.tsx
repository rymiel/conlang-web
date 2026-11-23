import { Button, ControlGroup, Divider, NumericInput, Tag } from "@blueprintjs/core";
import { useMemo, useState } from "react";

import { GenerationInstance } from "../lang/generation";
import { WordTransform } from "../lang/pipeline";
import { useData } from "../site/context";
import { useValidate } from "../site/validation";

function Content({ phonetic, generation }: { phonetic: WordTransform; generation: GenerationInstance }) {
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
  const ipa = `[${current
    .split(" ")
    .map((w) => phonetic(w, { nostress: true }))
    .join(" ")}]`;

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
    <p>{ipa}</p>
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
  const { config: lang } = useData();

  return <div className="page-content">
    <Content phonetic={lang.phonetic} generation={lang.generation} />
  </div>;
}
