import { Button, ControlGroup, Divider, NumericInput } from "@blueprintjs/core";
import { useState } from "react";

import { Phonetic } from "../components/transcription";
import { Validity } from "../components/validity";
import { GenerationInstance } from "../lang/generation";
import { useData } from "../site/context";
import { LangConfigData } from "../site/types";

function Content({ phonetic, generation }: { phonetic: LangConfigData["phonetic"]; generation: GenerationInstance }) {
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
      <Phonetic>{phonetic(current, { nostress: true })}</Phonetic>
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
    <Content phonetic={config.phonetic} generation={config.generation} />
  </div>;
}
