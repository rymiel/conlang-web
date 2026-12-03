import { Button, ControlGroup, Divider, NumericInput } from "@blueprintjs/core";
import { useState } from "react";

import { Pronunciation } from "../components/transcription";
import { Validity } from "../components/validity";
import { useData } from "../site/context";
import { LangConfigData } from "../site/types";

function Content({ config: { phonemic, phonetic, generation } }: { config: LangConfigData }) {
  const [sylls, setSylls] = useState(1);
  const [history, setHistory] = useState(() => [generation.generateWord(1)]);
  const [current, setCurrent] = useState(history[0]);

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
      <Pronunciation
        phonemic={phonemic(current, { nostress: true })}
        phonetic={phonetic?.(current, { nostress: true })}
      />
    </p>
    <p>
      <Validity lemma={current} />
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
    <Content config={config} />
  </div>;
}
