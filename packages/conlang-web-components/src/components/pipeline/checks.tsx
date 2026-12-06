import { Button, Card, Classes, H3, HTMLSelect, InputGroup, NonIdealState } from "@blueprintjs/core";
import { useState } from "react";
import { Link } from "react-router-dom";

import { CHECK_KINDS, CheckKind } from "../../lang/pipeline/checks";
import { PIPELINE_NAME, PipelineCheck, PipelineError, PipelinesConfig } from "../../lang/pipeline/config";
import { PipelineSet } from "../../lang/pipeline/set";
import { useData, useSite } from "../../site/context";
import { Failure, validate } from "../../site/validation";
import { plural } from "../../util";
import { MoreRows, NameCheck, nameCheck, NameInput, NewName, PAGE_ROWS, renameKey, withoutKey } from "./shared";

type Checks = NonNullable<PipelinesConfig["checks"]>;

function checkKind(check: PipelineCheck): CheckKind {
  return CHECK_KINDS.find((k) => check[k] !== undefined) ?? "require";
}

const CHECK_PLACEHOLDERS: Record<Exclude<CheckKind, "unchanged">, string> = {
  require: "Regex the whole word must match",
  forbid: "Regex that must match nowhere",
  syllable: "Regex for one syllable, with a named group for each part",
};

/** The check's kind field, with the regex for a kind that has one. */
function kindField(kind: CheckKind, pattern: string): Partial<PipelineCheck> {
  return kind === "unchanged" ? { unchanged: true } : { [kind]: pattern };
}

interface CheckEditorProps {
  name: string;
  check: PipelineCheck;
  errors: readonly PipelineError[];
  pipelines: readonly string[];
  nameCheck: NameCheck;
  setCheck: (check: PipelineCheck) => void;
  onRename: (name: string) => void;
  onDelete: () => void;
}
function CheckEditor({ name, check, errors, pipelines, nameCheck, setCheck, onRename, onDelete }: CheckEditorProps) {
  const kind = checkKind(check);
  const pattern = kind === "unchanged" ? "" : (check[kind] ?? "");
  const inputs = check.input === undefined || pipelines.includes(check.input) ? pipelines : [...pipelines, check.input];
  const { input: _, require: __, forbid: ___, syllable: ____, unchanged: _____, ...rest } = check;
  const { except: _except, ...withoutExcept } = check;

  return <Card compact className="pipeline-check">
    <div className="pipeline-check-header">
      <NameInput name={name} check={nameCheck} onRename={onRename} />
      <Button icon="trash" variant="minimal" intent="danger" aria-label={`Delete check ${name}`} onClick={onDelete} />
    </div>
    <div className="pipeline-check-header">
      <HTMLSelect
        value={check.input ?? ""}
        aria-label="Input"
        onChange={(e) => {
          const input = e.currentTarget.value;
          setCheck({ ...rest, ...kindField(kind, pattern), ...(input === "" ? {} : { input }) });
        }}
      >
        <option value="">Spelling</option>
        {inputs.map((n) => <option key={n} value={n}>
          Output of {n}
        </option>)}
      </HTMLSelect>
      <HTMLSelect
        value={kind}
        aria-label="Kind"
        onChange={(e) =>
          setCheck({
            ...rest,
            ...(check.input === undefined ? {} : { input: check.input }),
            ...kindField(e.currentTarget.value as CheckKind, pattern),
          })
        }
      >
        <option value="require">require (whole word)</option>
        <option value="forbid">forbid (anywhere)</option>
        <option value="syllable">syllable (each syllable)</option>
        <option value="unchanged">unchanged (input gives the word back)</option>
      </HTMLSelect>
    </div>
    {kind !== "unchanged" && <InputGroup
      className="pipeline-code"
      value={pattern}
      placeholder={CHECK_PLACEHOLDERS[kind]}
      fill
      spellCheck={false}
      onValueChange={(v) => setCheck({ ...check, [kind]: v })}
    />}
    <InputGroup
      className="pipeline-code"
      value={check.except ?? ""}
      placeholder="Exempt words that match this regex (optional)"
      fill
      spellCheck={false}
      onValueChange={(v) => setCheck(v === "" ? withoutExcept : { ...check, except: v })}
    />
    <InputGroup
      value={check.message}
      placeholder="Reason shown for a failure"
      fill
      onValueChange={(message) => setCheck({ ...check, message })}
    />
    {errors.map((e, i) => <div key={i} className="pipeline-error">
      {e.message}
    </div>)}
  </Card>;
}

interface ChecksEditorProps {
  checks: Checks;
  errors: readonly PipelineError[];
  pipelines: readonly string[];
  setChecks: (checks: Checks) => void;
  generation: number;
}
export function ChecksEditor({ checks, errors, pipelines, setChecks, generation }: ChecksEditorProps) {
  const check = nameCheck(PIPELINE_NAME, "letters, digits and _", Object.keys(checks));

  return <div className="pipeline-editor pipeline-checks">
    <H3>Checks</H3>
    {Object.keys(checks).length === 0 && <p className={Classes.TEXT_MUTED}>No checks yet.</p>}
    {Object.entries(checks).map(([name, value]) => <CheckEditor
      key={`${generation}:${name}`}
      name={name}
      check={value}
      errors={errors.filter((e) => e.check === name)}
      pipelines={pipelines}
      nameCheck={check}
      setCheck={(c) => setChecks({ ...checks, [name]: c })}
      onRename={(to) => setChecks(renameKey(checks, name, to))}
      onDelete={() => setChecks(withoutKey(checks, name))}
    />)}
    <NewName
      check={check}
      placeholder="New check"
      onCreate={(name) => setChecks({ ...checks, [name]: { require: "", message: "" } })}
    />
  </div>;
}

interface ChecksPanelProps {
  draft: PipelinesConfig;
  set: PipelineSet;
}
/** Runs the draft's checks on every word. */
export function ChecksPanel({ draft, set }: ChecksPanelProps) {
  const { useValidationCandidates, transformConfig } = useSite();
  const { config } = useData();
  const candidates = useValidationCandidates();
  const [result, setResult] = useState<{ set: PipelineSet; failures: readonly Failure[] } | null>(null);
  const [limit, setLimit] = useState(PAGE_ROWS);
  const words = plural(candidates.length, "word");

  let footer = null;
  if (result !== null && result.failures.length === 0) {
    footer = <NonIdealState icon="tick-circle" title={`All ${words} passed`} />;
  } else if (result !== null) {
    const failed = new Set(result.failures.map((f) => f.candidate.key)).size;
    footer = <>
      <p className="pipeline-summary">
        {failed} of {words} failed.
      </p>
      <ul className="pipeline-check-failures">
        {result.failures.slice(0, limit).map(({ candidate: c, message, check }, i) => <li key={i}>
          {c.link === undefined ? c.label : <Link to={c.link}>{c.label}</Link>}: {message}
          <span className={Classes.TEXT_MUTED}> ({check})</span>
        </li>)}
      </ul>
      <MoreRows
        limit={limit}
        total={result.failures.length}
        unit="failure"
        onMore={() => setLimit((l) => l + PAGE_ROWS)}
      />
    </>;
  }

  return <div className="pipeline-output">
    <Button
      intent="success"
      text={`Run checks (${words})`}
      fill
      disabled={set.errors.length > 0}
      onClick={() => {
        const lang = transformConfig({ ...config.config, pipelines: draft });
        setLimit(PAGE_ROWS);
        setResult({ set, failures: validate(candidates, lang) });
      }}
    />
    {set.errors.length > 0 && <p className={Classes.TEXT_MUTED}>
      Fix {plural(set.errors.length, "error")} to run the checks.
    </p>}
    {result !== null && result.set !== set && <p className={Classes.TEXT_MUTED}>
      The pipelines or checks have changed since this run.
    </p>}
    {footer}
  </div>;
}
