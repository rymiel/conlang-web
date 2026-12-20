import { Button, Classes, FormGroup, HTMLSelect, Icon, NonIdealState, NumericInput, Switch } from "@blueprintjs/core";
import { CSSProperties, KeyboardEvent, useEffect, useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { Pronunciation } from "../components/transcription";
import { partName } from "../config";
import { entryPoint, useData, useSite } from "../site/context";
import { WordLinks } from "../site/display";
import { Batch, generateBatch, MAX_BATCHES, readHistory, tally } from "../site/generate";
import { LANGUAGES } from "../site/languages";
import { descendancyOf } from "../site/lineage";
import { RelatedConfig } from "../site/related";
import { Entry, LangConfigData } from "../site/types";
import { validate } from "../site/validation";
import { uri } from "../util";

interface Word {
  readonly raw: string;
  readonly lemma: string;
  readonly problems: readonly string[];
}

/** Makes a lemma from the generator's raw output, with a part's flags. */
function lemmaMaker(config: LangConfigData, part: string): (raw: string) => string {
  const generate = entryPoint(config, "generate");
  return (raw) => generate({ lemma: raw, part });
}

/** Makes a lemma from the generator's raw output and checks it, with a part's flags. */
function describer(config: LangConfigData, part: string): (raw: string) => Word {
  const lemmaOf = lemmaMaker(config, part);
  return (raw) => {
    const lemma = lemmaOf(raw);
    const candidate = { key: lemma, label: `"${lemma}"`, word: lemma, entry: { lemma, part } };
    return { raw, lemma, problems: validate([candidate], config).map((f) => f.message) };
  };
}

function useHistory(): [readonly Batch[], (update: (history: readonly Batch[]) => readonly Batch[]) => void] {
  const { tag } = useSite();
  const key = `generate:${tag}`;
  const [history, setHistory] = useState<readonly Batch[]>(() => readHistory(sessionStorage.getItem(key)));
  useEffect(() => sessionStorage.setItem(key, JSON.stringify(history)), [key, history]);
  return [history, setHistory];
}

interface Prediction {
  readonly language: string;
  readonly predict: (lemma: string, part: string) => string;
  readonly config: RelatedConfig | undefined;
}

function usePredictions(): readonly Prediction[] {
  const { id } = useSite();
  const { config, related } = useData();
  return useMemo(
    () =>
      descendancyOf(id).map((d) => {
        const run = entryPoint(config, d.predict);
        return {
          language: LANGUAGES[d.descendant].name,
          predict: (lemma, part) => run({ lemma, part }),
          config: related.get(d.descendant)?.config,
        };
      }),
    [id, config, related],
  );
}

function PredictionCell({ prediction, lemma, part }: { prediction: Prediction; lemma: string; part: string }) {
  const predicted = prediction.predict(lemma, part);
  const { config } = prediction;
  return <div>
    <div>
      <i>{predicted}</i>
    </div>
    {config && <div className="generate-small">
      <Pronunciation phonemic={config.phonemic(predicted)} phonetic={config.phonetic?.(predicted)} />
    </div>}
  </div>;
}

function Problem({ text }: { text: string }) {
  return <div className="generate-note">
    <Icon icon="cross" intent="danger" />
    <span>{text}</span>
  </div>;
}

interface RowProps {
  readonly word: Word;
  readonly part: string;
  readonly rejected: boolean;
  readonly existing: ReadonlyMap<string, readonly Entry[]>;
  readonly predictions: readonly Prediction[];
}

function Row({ word: { raw, lemma, problems }, part, rejected, existing, predictions }: RowProps) {
  const { config } = useData();
  const flags = config.pipelines.partFlags(part);
  const homonyms = existing.get(lemma) ?? [];
  const newLink = part === "" ? uri`/new?lemma=${lemma}` : uri`/new?lemma=${lemma}&part=${part}`;

  return <div className={`generate-row${rejected ? " generate-rejected" : ""}`}>
    <div className="generate-lemma" title={raw === lemma ? undefined : raw}>
      {lemma}
    </div>
    <div>
      <Pronunciation phonemic={config.phonemic(lemma, flags)} phonetic={config.phonetic?.(lemma, flags)} />
    </div>
    {predictions.map((p) => <PredictionCell key={p.language} prediction={p} lemma={lemma} part={part} />)}
    <div className="generate-notes">
      {problems.map((p) => <Problem key={p} text={p} />)}
      {homonyms.length > 0 && <div className="generate-note">
        <Icon icon="duplicate" intent="warning" />
        <span>
          Exists: <WordLinks entries={homonyms} after={(e) => ` (${partName(config.parts, e.part).toLowerCase()})`} />
        </span>
      </div>}
    </div>
    <div className="generate-actions">
      {!rejected && <Link to={newLink}>
        <Icon icon="add" /> New
      </Link>}
    </div>
  </div>;
}

interface BatchProps {
  readonly batch: Batch;
  readonly showRejected: boolean;
  readonly existing: ReadonlyMap<string, readonly Entry[]>;
  readonly predictions: readonly Prediction[];
}

function BatchView({ batch, showRejected, existing, predictions }: BatchProps) {
  const { config } = useData();
  const { words, rejected } = useMemo(() => {
    const describe = describer(config, batch.part);
    return { words: batch.words.map(describe), rejected: batch.rejected.map(describe) };
  }, [config, batch]);
  const reasons = tally(rejected.flatMap((w) => w.problems));
  const details = [
    `${batch.syllables} ${batch.syllables === 1 ? "syllable" : "syllables"}`,
    ...(batch.part === "" ? [] : [partName(config.parts, batch.part).toLowerCase()]),
  ];
  const row = (word: Word, isRejected: boolean) => <Row
    key={word.raw}
    word={word}
    part={batch.part}
    rejected={isRejected}
    existing={existing}
    predictions={predictions}
  />;

  return <section className="generate-batch">
    <div className={`generate-summary ${Classes.TEXT_MUTED}`}>
      {words.length} {words.length === 1 ? "word" : "words"}, {details.join(", ")}
      {rejected.length > 0 && <>
        {" · "}
        {rejected.length} rejected: {reasons.map(([message, n]) => `${message} ×${n}`).join(", ")}
      </>}
    </div>
    {words.map((w) => row(w, false))}
    {showRejected && rejected.map((w) => row(w, true))}
  </section>;
}

function Content() {
  const { config, entries } = useData();
  const id = useId();
  const [history, setHistory] = useHistory();
  const [count, setCount] = useState(10);
  const [syllables, setSyllables] = useState(1);
  const [part, setPart] = useState("");
  const [showRejected, setShowRejected] = useState(false);
  const predictions = usePredictions();

  const existing = useMemo(() => {
    const byLemma = new Map<string, Entry[]>();
    for (const e of entries) byLemma.set(e.lemma, [...(byLemma.get(e.lemma) ?? []), e]);
    return byLemma;
  }, [entries]);

  if (config.generation.empty) {
    return <NonIdealState
      icon="random"
      title="No generator"
      description={<Link to="/config/generation">Configure the generator.</Link>}
    />;
  }

  const generate = () => {
    const describe = describer(config, part);
    const seen = new Set(history.flatMap((b) => [...b.words, ...b.rejected].map(lemmaMaker(config, b.part))));
    const batch = generateBatch({
      count,
      next: () => config.generation.generateWord(syllables),
      describe: (raw) => {
        const { lemma, problems } = describe(raw);
        return { lemma, valid: problems.length === 0 };
      },
      seen,
    });
    const nextId = Math.max(0, ...history.map((b) => b.id)) + 1;
    setHistory((h) => [{ id: nextId, syllables, part, ...batch }, ...h].slice(0, MAX_BATCHES));
  };
  const onEnter = (e: KeyboardEvent) => {
    if (e.key === "Enter") generate();
  };

  const columns = ["minmax(0, 1fr)", "minmax(0, 1fr)", ...predictions.map(() => "minmax(0, 1fr)")];
  const style = { "--generate-columns": `${columns.join(" ")} minmax(0, 1.5fr) 4em` } as CSSProperties;

  return <div className="generate-page" style={style}>
    <div className="generate-sticky">
      <div className="generate-controls">
        <FormGroup inline label="Words" labelFor={`${id}-count`}>
          <NumericInput
            id={`${id}-count`}
            value={count}
            min={1}
            max={100}
            clampValueOnBlur
            onValueChange={(v) => Number.isFinite(v) && setCount(v)}
            onKeyDown={onEnter}
          />
        </FormGroup>
        <FormGroup inline label="Syllables" labelFor={`${id}-syllables`}>
          <NumericInput
            id={`${id}-syllables`}
            value={syllables}
            min={1}
            max={10}
            clampValueOnBlur
            onValueChange={(v) => Number.isFinite(v) && setSyllables(v)}
            onKeyDown={onEnter}
          />
        </FormGroup>
        <FormGroup inline label="Part" labelFor={`${id}-part`}>
          <HTMLSelect id={`${id}-part`} value={part} onChange={(e) => setPart(e.currentTarget.value)}>
            <option value="">No part</option>
            {Object.entries(config.parts).map(([key, name]) => <option key={key} value={key}>
              {name}
            </option>)}
          </HTMLSelect>
        </FormGroup>
        <Button intent="primary" icon="random" text="Generate" onClick={generate} />
        <Switch
          label="Show rejected"
          checked={showRejected}
          onChange={(e) => setShowRejected(e.currentTarget.checked)}
        />
        <Button
          variant="minimal"
          icon="trash"
          text="Clear"
          disabled={history.length === 0}
          onClick={() => setHistory(() => [])}
        />
      </div>
      {history.length > 0 && <div className={`generate-row generate-head ${Classes.TEXT_MUTED}`}>
        <div>Lemma</div>
        <div>Pronunciation</div>
        {predictions.map((p) => <div key={p.language}>{p.language}</div>)}
        <div />
        <div />
      </div>}
    </div>
    {history.length === 0 ? (
      <NonIdealState icon="random" title="Nothing generated" />
    ) : (
      history.map((b) => <BatchView
        key={b.id}
        batch={b}
        showRejected={showRejected}
        existing={existing}
        predictions={predictions}
      />)
    )}
  </div>;
}

export default function GeneratePage() {
  return <div className="page-content">
    <Content />
  </div>;
}
