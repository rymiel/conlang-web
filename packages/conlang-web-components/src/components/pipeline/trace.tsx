import { Button, Callout, Checkbox, Classes, H4, InputGroup } from "@blueprintjs/core";
import { Fragment, memo, ReactNode } from "react";

import { phraseKey, PhraseRun, runPhrase, wordKey, WordRun } from "../../lang/pipeline/preview";
import { Flags, PipelineRunError, StackFrame, TraceStep } from "../../lang/pipeline/run";
import { PipelineSet } from "../../lang/pipeline/set";
import { HighlightedLine } from "./source";

function formatStack(stack: readonly StackFrame[]): string {
  const frames = stack.map((f) => `${f.pipeline}:${f.line}`);
  if (frames.length <= 8) return frames.join(" → ");
  return [...frames.slice(0, 4), `… ${frames.length - 7} more …`, ...frames.slice(-3)].join(" → ");
}

interface TraceRowsProps {
  steps: readonly TraceStep[];
  set: PipelineSet;
  depth: number;
  onCall: (name: string) => void;
}
function TraceRows({ steps, set, depth, onCall }: TraceRowsProps) {
  return steps.map((step, i) => {
    const line = set.get(step.pipeline)?.source[step.line - 1];
    return <Fragment key={i}>
      <span className="pipeline-line-number">
        {depth > 0 && <span className="pipeline-trace-pipeline">{step.pipeline}:</span>}
        {step.line}
      </span>
      <div className="pipeline-trace-line" style={{ paddingLeft: `${depth}rem` }}>
        {line !== undefined && <HighlightedLine line={line} onCall={onCall} />}
      </div>
      <span className="pipeline-trace-result">{step.calls === undefined && step.result}</span>
      {step.calls !== undefined && <TraceRows steps={step.calls} set={set} depth={depth + 1} onCall={onCall} />}
    </Fragment>;
  });
}

function TraceNote({ label }: { label: string }) {
  return <>
    <span />
    <i className={Classes.TEXT_MUTED}>{label}</i>
    <span />
  </>;
}

interface WordTraceProps {
  run: WordRun;
  set: PipelineSet;
  note?: string;
  onCall: (name: string) => void;
}
function WordTrace({ run, set, note, onCall }: WordTraceProps) {
  const { word, trace, end, error } = run;
  return <div className="pipeline-try-word">
    <p className="pipeline-try-result">
      {word} → <b>{end ?? "?"}</b>
      {note !== undefined && <span className={`pipeline-try-note ${Classes.TEXT_MUTED}`}>{note}</span>}
    </p>
    {error !== null ? (
      <Callout intent="danger" icon="error" className="pipeline-errors">
        {error.message}
        {error instanceof PipelineRunError && <div className="pipeline-try-stack">{formatStack(error.callStack)}</div>}
      </Callout>
    ) : (
      <div className="pipeline-trace">
        {trace !== null && <TraceRows steps={trace.steps} set={set} depth={0} onCall={onCall} />}
        {trace !== null && trace.steps.length === 0 && <TraceNote label="no changes" />}
      </div>
    )}
  </div>;
}

export function PhraseTrace({
  run,
  set,
  onCall,
}: {
  run: PhraseRun;
  set: PipelineSet;
  onCall: (name: string) => void;
}) {
  return run.runs.map((r, i) => <WordTrace key={i} run={r} set={set} onCall={onCall} />);
}

export function DiffColumns({ saved, draft }: { saved: ReactNode; draft: ReactNode }) {
  return <div className="pipeline-diff">
    <div>
      <H4>Saved</H4>
      {saved}
    </div>
    <div>
      <H4>Draft</H4>
      {draft}
    </div>
  </div>;
}

interface WordDiffProps {
  saved: WordRun;
  draft: WordRun;
  savedSet: PipelineSet;
  draftSet: PipelineSet;
  onCall: (name: string) => void;
}
function WordDiff({ saved, draft, savedSet, draftSet, onCall }: WordDiffProps) {
  if (wordKey(saved) === wordKey(draft)) {
    return <WordTrace run={draft} set={draftSet} note="same as saved" onCall={onCall} />;
  }
  return <div className="pipeline-try-word">
    <DiffColumns
      saved={<WordTrace run={saved} set={savedSet} onCall={onCall} />}
      draft={<WordTrace run={draft} set={draftSet} onCall={onCall} />}
    />
  </div>;
}

interface FlagsBarProps {
  flags: Flags;
  flagNames: readonly string[];
  setFlag: (name: string, on: boolean) => void;
}
export function FlagsBar({ flags, flagNames, setFlag }: FlagsBarProps) {
  return <div className="pipeline-flags">
    {flagNames.map((f) => <Checkbox
      key={f}
      inline
      label={f}
      checked={flags[f] === true}
      onChange={(e) => setFlag(f, e.currentTarget.checked)}
    />)}
  </div>;
}

interface TryPanelProps {
  set: PipelineSet;
  name: string;
  savedSet: PipelineSet | null;
  runnable: boolean;
  blocked: string | null;
  input: string;
  setInput: (input: string) => void;
  flags: Flags;
  onCall: (name: string) => void;
}
export const TryPanel = memo(function TryPanel(props: TryPanelProps) {
  const { set, savedSet, name, runnable, blocked, input, setInput, flags, onCall } = props;
  const phrase = runnable ? runPhrase(set, name, input, flags) : null;
  const saved = phrase === null || savedSet === null ? null : runPhrase(savedSet, name, input, flags);
  const runs = phrase?.runs ?? [];
  const end = runs.map((r) => r.end ?? "?").join(" ");

  const traces = (phrase: PhraseRun) => {
    if (saved !== null && savedSet !== null) {
      return phrase.runs.map((r, i) => <WordDiff
        key={i}
        saved={saved.runs[i]}
        draft={r}
        savedSet={savedSet}
        draftSet={set}
        onCall={onCall}
      />);
    }
    return <PhraseTrace run={phrase} set={set} onCall={onCall} />;
  };

  return <div className="pipeline-try">
    <InputGroup
      size="large"
      value={input}
      placeholder={`Try ${name} on a word or a phrase…`}
      spellCheck={false}
      onValueChange={setInput}
      rightElement={
        input === "" ? undefined : (
          <Button variant="minimal" icon="cross" intent="danger" aria-label="Clear" onClick={() => setInput("")} />
        )
      }
    />
    {blocked !== null && <p className={Classes.TEXT_MUTED}>{blocked}</p>}
    {runs.length > 1 && <p className="pipeline-try-result">
      {input.trim()} → <b>{end}</b>
      {saved !== null && phraseKey(saved) !== phraseKey(phrase) && <span
        className={`pipeline-try-note ${Classes.TEXT_MUTED}`}
      >
        saved: {saved.runs.map((r) => r.end ?? "?").join(" ")}
      </span>}
    </p>}
    {phrase !== null && traces(phrase)}
  </div>;
});
