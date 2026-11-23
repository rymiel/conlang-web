import {
  Alert,
  Button,
  Callout,
  Card,
  Checkbox,
  Classes,
  Code,
  ControlGroup,
  Divider,
  FormGroup,
  H3,
  H4,
  HTMLSelect,
  HTMLTable,
  Icon,
  InputGroup,
  NonIdealState,
  PopoverNext as Popover,
  Switch,
  Tag,
  TextArea,
} from "@blueprintjs/core";
import { Fragment, memo, PropsWithChildren, ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { Link, useBlocker } from "react-router-dom";
import reactStringReplace from "react-string-replace";

import PendingFieldset from "../components/PendingFieldset";
import { importLegacySoundChange } from "../lang/legacyImport";
import {
  CHECK_KINDS,
  CheckFailure,
  CheckKind,
  DEFAULT_PIPELINES,
  FLAG_NAME,
  GROUP_NAME,
  ParsedPipeline,
  ParsedRule,
  PIPELINE_NAME,
  PipelineCheck,
  PipelineError,
  PipelineGroup,
  PipelineLine,
  PipelineRunError,
  PipelinesConfig,
  PipelineSet,
  PipelineTable,
  SoundChangeHooks,
  StackFrame,
  Trace,
  TraceStep,
} from "../lang/pipeline";
import { DEFAULT_SOUND_CHANGE, Flags, SoundChangeConfig } from "../lang/soundChange";
import { configOrEmpty } from "../providers/config";
import { useAction } from "../site/action";
import { useData, useSite } from "../site/context";
import { showSuccess } from "../site/toast";
import { LegacyPipeline, ValidationCandidate } from "../site/types";

type Named<T> = { readonly [name: string]: T };
type Groups = PipelinesConfig["groups"];
type Tables = NonNullable<PipelinesConfig["tables"]>;
type Checks = NonNullable<PipelinesConfig["checks"]>;
type NameCheck = (name: string) => string | null;

const EMPTY_ITEM = "∅";
const OLD_INPUTS = "@old";
const CHECKS = "@checks";
const TABLES = "@tables";
const PAGE_ROWS = 200;

function renameKey<T>(record: Named<T>, from: string, to: string): Named<T> {
  return Object.fromEntries(Object.entries(record).map(([k, v]) => [k === from ? to : k, v]));
}

function withoutKey<T>(record: Named<T>, key: string): Named<T> {
  const { [key]: _, ...rest } = record;
  return rest;
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  const set = new Set(a);
  return set.size === new Set(b).size && b.every((i) => set.has(i));
}

function tablesOf(config: PipelinesConfig): Tables {
  return config.tables ?? {};
}

function sameData(a: PipelinesConfig, b: PipelinesConfig): boolean {
  return (
    JSON.stringify(a.groups) === JSON.stringify(b.groups) && JSON.stringify(tablesOf(a)) === JSON.stringify(tablesOf(b))
  );
}

function sameSource(a: PipelinesConfig, b: PipelinesConfig): boolean {
  return sameData(a, b) && JSON.stringify(a.pipelines) === JSON.stringify(b.pipelines);
}

function checksOf(config: PipelinesConfig): Checks {
  return config.checks ?? {};
}

function sameConfig(a: PipelinesConfig, b: PipelinesConfig): boolean {
  return (
    sameSource(a, b) && sameSet(a.enabled, b.enabled) && JSON.stringify(checksOf(a)) === JSON.stringify(checksOf(b))
  );
}

function nameCheck(pattern: RegExp, allowed: string, existing: readonly string[]): NameCheck {
  return (name) => {
    if (name === "") return "Enter a name.";
    if (!pattern.test(name)) return `Use only ${allowed}.`;
    if (existing.includes(name)) return "That name is already used.";
    return null;
  };
}

function listToText(items: readonly string[]): string {
  return items.map((i) => (i === "" ? EMPTY_ITEM : i)).join(" ");
}

function textToList(text: string): readonly string[] {
  return text
    .split(/\s+/)
    .filter((i) => i !== "")
    .map((i) => (i === EMPTY_ITEM ? "" : i));
}

interface NameInputProps {
  name: string;
  check: NameCheck;
  onRename: (name: string) => void;
  small?: boolean;
}
function NameInput({ name, check, onRename, small }: NameInputProps) {
  const [value, setValue] = useState(name);
  const error = value === name ? null : check(value);
  const commit = () => {
    if (value !== name && error === null) onRename(value);
    else setValue(name);
  };

  return <FormGroup className="pipeline-name" helperText={error} intent={error === null ? "none" : "danger"}>
    <InputGroup
      value={value}
      size={small ? "small" : "medium"}
      intent={error === null ? "none" : "danger"}
      onValueChange={setValue}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter" && error === null) commit();
        if (e.key === "Escape") setValue(name);
      }}
    />
  </FormGroup>;
}

interface NewNameProps {
  check: NameCheck;
  placeholder: string;
  onCreate: (name: string) => void;
}
function NewName({ check, placeholder, onCreate, children }: PropsWithChildren<NewNameProps>) {
  const [value, setValue] = useState("");
  const error = value === "" ? null : check(value);
  const create = () => {
    if (value === "" || error !== null) return;
    onCreate(value);
    setValue("");
  };

  return <FormGroup className="pipeline-new" helperText={error} intent={error === null ? "none" : "danger"}>
    <ControlGroup fill>
      <InputGroup
        value={value}
        placeholder={placeholder}
        intent={error === null ? "none" : "danger"}
        onValueChange={setValue}
        onKeyDown={(e) => e.key === "Enter" && create()}
      />
      {children}
      <Button
        className={Classes.FIXED}
        icon="plus"
        intent="success"
        aria-label={placeholder}
        disabled={value === "" || error !== null}
        onClick={create}
      />
    </ControlGroup>
  </FormGroup>;
}

function ListGroupInput({
  items,
  setItems,
}: {
  items: readonly string[];
  setItems: (items: readonly string[]) => void;
}) {
  const [text, setText] = useState(() => listToText(items));

  return <>
    <TextArea
      className="pipeline-code"
      value={text}
      autoResize
      fill
      spellCheck={false}
      onChange={(e) => {
        setText(e.currentTarget.value);
        setItems(textToList(e.currentTarget.value));
      }}
    />
    <div className={Classes.TEXT_MUTED}>
      {items.length} item{items.length === 1 ? "" : "s"}
    </div>
  </>;
}

function GroupValueInput({ value, setValue }: { value: PipelineGroup; setValue: (value: PipelineGroup) => void }) {
  if (typeof value === "string") {
    return <InputGroup className="pipeline-code" value={value} fill spellCheck={false} onValueChange={setValue} />;
  }
  return <ListGroupInput items={value} setItems={setValue} />;
}

interface GroupsEditorProps {
  groups: Groups;
  errors: readonly PipelineError[];
  setGroups: (groups: Groups) => void;
  generation: number;
}
function GroupsEditor({ groups, errors, setGroups, generation }: GroupsEditorProps) {
  const general = errors.filter((e) => e.group === undefined);
  const [kind, setKind] = useState<"string" | "list">("string");
  const check = nameCheck(GROUP_NAME, "letters and _", Object.keys(groups));

  return <div className="pipeline-groups">
    <H3>Groups</H3>
    {general.length > 0 && <ErrorList errors={general} />}
    {Object.keys(groups).length === 0 && <p className={Classes.TEXT_MUTED}>No groups yet.</p>}
    <div className="pipeline-groups-scroll" hidden={Object.keys(groups).length === 0}>
      <HTMLTable compact className="pipeline-groups-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Kind</th>
            <th>Value</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {Object.entries(groups).map(([name, value]) => <tr key={`${generation}:${name}`}>
            <td>
              <NameInput name={name} check={check} onRename={(to) => setGroups(renameKey(groups, name, to))} />
            </td>
            <td>
              <Tag minimal>{typeof value === "string" ? "string" : "list"}</Tag>
            </td>
            <td>
              <GroupValueInput value={value} setValue={(v) => setGroups({ ...groups, [name]: v })} />
              {errors
                .filter((e) => e.group === name)
                .map((e, i) => <div key={i} className="pipeline-error">
                  {e.message}
                </div>)}
            </td>
            <td>
              <Button
                icon="trash"
                variant="minimal"
                intent="danger"
                aria-label={`Delete group ${name}`}
                onClick={() => setGroups(withoutKey(groups, name))}
              />
            </td>
          </tr>)}
        </tbody>
      </HTMLTable>
    </div>
    <NewName
      check={check}
      placeholder="New group"
      onCreate={(name) => setGroups({ ...groups, [name]: kind === "string" ? "" : [] })}
    >
      <HTMLSelect
        className={Classes.FIXED}
        value={kind}
        onChange={(e) => setKind(e.currentTarget.value as "string" | "list")}
      >
        <option value="string">string</option>
        <option value="list">list</option>
      </HTMLSelect>
    </NewName>
  </div>;
}

function columnName(index: number): string {
  let name = "";
  let rest = index;
  while (rest >= 0) {
    name = String.fromCharCode(97 + (rest % 26)) + name;
    rest = Math.floor(rest / 26) - 1;
  }
  return name;
}

function nextColumnName(columns: readonly string[]): string {
  let n = 0;
  while (columns.includes(columnName(n))) n++;
  return columnName(n);
}

function listOf<T>(value: readonly T[] | unknown): readonly T[] {
  return Array.isArray(value) ? value : [];
}

interface TableEditorProps {
  name: string;
  table: PipelineTable;
  errors: readonly PipelineError[];
  nameCheck: NameCheck;
  setTable: (table: PipelineTable) => void;
  onRename: (name: string) => void;
  onDelete: () => void;
}
function TableEditor({ name, table, errors, nameCheck: check, setTable, onRename, onDelete }: TableEditorProps) {
  const columns = listOf<string>(table.columns);
  const rows = listOf<readonly string[]>(table.rows).map((row) => listOf<string>(row));
  const columnCheck = nameCheck(GROUP_NAME, "letters and _", columns);
  const update = (columns: readonly string[], rows: readonly (readonly string[])[]) => setTable({ columns, rows });
  const setCell = (r: number, c: number, value: string) =>
    update(
      columns,
      rows.map((row, i) =>
        i !== r
          ? row
          : Array.from({ length: Math.max(row.length, columns.length) }, (_, j) => (j === c ? value : (row[j] ?? ""))),
      ),
    );

  return <Card compact className="pipeline-table">
    <div className="pipeline-table-header">
      <NameInput name={name} check={check} onRename={onRename} />
      <Button icon="trash" variant="minimal" intent="danger" aria-label={`Delete table ${name}`} onClick={onDelete} />
    </div>
    {errors.map((e, i) => <div key={i} className="pipeline-error">
      {e.message}
    </div>)}
    <div className="pipeline-groups-scroll">
      <HTMLTable compact className="pipeline-table-grid">
        <thead>
          <tr>
            {columns.map((column, c) => <th key={`${c}:${column}`}>
              <div className="pipeline-table-column">
                <NameInput
                  name={column}
                  small
                  check={columnCheck}
                  onRename={(to) =>
                    update(
                      columns.map((x, j) => (j === c ? to : x)),
                      rows,
                    )
                  }
                />
                <Button
                  icon="cross"
                  size="small"
                  variant="minimal"
                  intent="danger"
                  aria-label={`Delete column ${column}`}
                  disabled={columns.length <= 1}
                  onClick={() =>
                    update(
                      columns.filter((_, j) => j !== c),
                      rows.map((row) => row.filter((_, j) => j !== c)),
                    )
                  }
                />
              </div>
            </th>)}
            <th>
              <Button
                icon="plus"
                size="small"
                variant="minimal"
                intent="success"
                aria-label="Add a column"
                onClick={() =>
                  update(
                    [...columns, nextColumnName(columns)],
                    rows.map((row) => [...row, ""]),
                  )
                }
              />
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => <tr key={r}>
            {columns.map((_, c) => <td key={c}>
              <InputGroup
                className="pipeline-code pipeline-cell"
                size="small"
                value={row[c] ?? ""}
                placeholder={EMPTY_ITEM}
                spellCheck={false}
                onValueChange={(value) => setCell(r, c, value)}
              />
            </td>)}
            <td>
              <Button
                icon="trash"
                size="small"
                variant="minimal"
                intent="danger"
                aria-label={`Delete row ${r + 1}`}
                disabled={rows.length <= 1}
                onClick={() =>
                  update(
                    columns,
                    rows.filter((_, i) => i !== r),
                  )
                }
              />
            </td>
          </tr>)}
        </tbody>
      </HTMLTable>
    </div>
    <div>
      <Button
        icon="add-row-bottom"
        text="Add row"
        variant="minimal"
        intent="success"
        onClick={() => update(columns, [...rows, columns.map(() => "")])}
      />
    </div>
  </Card>;
}

interface TablesEditorProps {
  tables: Tables;
  errors: readonly PipelineError[];
  setTables: (tables: Tables) => void;
  generation: number;
}
function TablesEditor({ tables, errors, setTables, generation }: TablesEditorProps) {
  const check = nameCheck(GROUP_NAME, "letters and _", Object.keys(tables));

  return <div className="pipeline-groups">
    <H3>Tables</H3>
    {Object.keys(tables).length === 0 && <p className={Classes.TEXT_MUTED}>No tables yet.</p>}
    {Object.entries(tables).map(([name, table]) => <TableEditor
      key={`${generation}:${name}`}
      name={name}
      table={table}
      errors={errors.filter((e) => e.table === name)}
      nameCheck={check}
      setTable={(t) => setTables({ ...tables, [name]: t })}
      onRename={(to) => setTables(renameKey(tables, name, to))}
      onDelete={() => setTables(withoutKey(tables, name))}
    />)}
    <NewName
      check={check}
      placeholder="New table"
      onCreate={(name) => setTables({ ...tables, [name]: { columns: ["a", "b"], rows: [["", ""]] } })}
    />
  </div>;
}

function checkKind(check: PipelineCheck): CheckKind {
  return CHECK_KINDS.find((k) => check[k] !== undefined) ?? "require";
}

const CHECK_PLACEHOLDERS: Record<CheckKind, string> = {
  require: "Regex the whole word must match",
  forbid: "Regex that must match nowhere",
  syllable: "Regex for one syllable, with a named group for each part",
};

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
  const pattern = check[kind] ?? "";
  const inputs = check.input === undefined || pipelines.includes(check.input) ? pipelines : [...pipelines, check.input];
  const { input: _, require: __, forbid: ___, syllable: ____, ...rest } = check;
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
          setCheck({ ...rest, [kind]: pattern, ...(input === "" ? {} : { input }) });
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
            [e.currentTarget.value]: pattern,
          })
        }
      >
        <option value="require">require (whole word)</option>
        <option value="forbid">forbid (anywhere)</option>
        <option value="syllable">syllable (each syllable)</option>
      </HTMLSelect>
    </div>
    <InputGroup
      className="pipeline-code"
      value={pattern}
      placeholder={CHECK_PLACEHOLDERS[kind]}
      fill
      spellCheck={false}
      onValueChange={(v) => setCheck({ ...check, [kind]: v })}
    />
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
function ChecksEditor({ checks, errors, pipelines, setChecks, generation }: ChecksEditorProps) {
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

function hookedRunner(set: PipelineSet, hooks: SoundChangeHooks) {
  return (name: string, word: string): string => {
    const pipelineHooks = hooksFor(name, hooks);
    if (pipelineHooks === null) return set.run(name, word);
    return pipelineHooks.finalize(set.run(name, pipelineHooks.initialize(word, {})), {});
  };
}

type CheckResult = readonly [candidate: ValidationCandidate, failure: CheckFailure];

function runChecks(
  set: PipelineSet,
  candidates: readonly ValidationCandidate[],
  hooks: SoundChangeHooks,
): CheckResult[] {
  const run = hookedRunner(set, hooks);
  return candidates.flatMap((c) => {
    const failures = new Map<string, CheckFailure>();
    for (const word of c.word.split(" ").filter((w) => w !== "")) {
      for (const f of set.check(word, run)) if (!failures.has(f.check)) failures.set(f.check, f);
    }
    return [...failures.values()].map((f) => [c, f] as const);
  });
}

interface ChecksPanelProps {
  set: PipelineSet;
  hooks: SoundChangeHooks;
}
function ChecksPanel({ set, hooks }: ChecksPanelProps) {
  const { useValidationCandidates } = useSite();
  const candidates = useValidationCandidates();
  const [result, setResult] = useState<{ set: PipelineSet; failures: readonly CheckResult[] } | null>(null);
  const [limit, setLimit] = useState(PAGE_ROWS);
  const blocked =
    set.errors.length > 0
      ? `Fix ${plural(set.errors.length, "error")} to run the checks.`
      : set.checks.size === 0
        ? "There are no checks to run."
        : null;

  let footer = null;
  if (result !== null && result.failures.length === 0) {
    footer = <NonIdealState icon="tick-circle" title="All words passed the checks" />;
  } else if (result !== null) {
    const failed = new Set(result.failures.map(([c]) => c.key)).size;
    footer = <>
      <p className="pipeline-results-mode">
        {failed} of {plural(candidates.length, "entry", "entries")} failed.
      </p>
      <ul className="pipeline-check-failures">
        {result.failures.slice(0, limit).map(([c, f], i) => <li key={i}>
          {c.link === undefined ? c.label : <Link to={c.link}>{c.label}</Link>}: {f.message}{" "}
          <span className={Classes.TEXT_MUTED}>({f.check})</span>
        </li>)}
      </ul>
      {result.failures.length > limit && <div className="pipeline-results-more">
        <span className={Classes.TEXT_MUTED}>
          Showing {limit} of {plural(result.failures.length, "failure")}.
        </span>
        <Button
          text={`Show ${Math.min(PAGE_ROWS, result.failures.length - limit)} more`}
          variant="minimal"
          intent="primary"
          onClick={() => setLimit((l) => l + PAGE_ROWS)}
        />
      </div>}
    </>;
  }

  return <div className="pipeline-output">
    <Button
      intent="success"
      text={`Run checks (${plural(candidates.length, "entry", "entries")})`}
      fill
      disabled={blocked !== null}
      onClick={() => {
        setLimit(PAGE_ROWS);
        setResult({ set, failures: runChecks(set, candidates, hooks) });
      }}
    />
    {blocked !== null && <p className={Classes.TEXT_MUTED}>{blocked}</p>}
    {result !== null && result.set !== set && <p className={Classes.TEXT_MUTED}>
      The pipelines or checks have changed since this run.
    </p>}
    {footer}
  </div>;
}

function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`;
}

function tags(s: string): ReactNode {
  if (s === "") {
    return <Tag intent="danger" minimal>
      ∅
    </Tag>;
  }
  return reactStringReplace(s, /(\{[A-Za-z_]+(?:\.[A-Za-z_]+)?\})/, (m, i) => <Tag key={i} intent="primary" minimal>
    {m.slice(1, -1)}
  </Tag>);
}

function RuleView({ rule: { from, to, left, right }, table }: { rule: ParsedRule; table: boolean }) {
  return <>
    <Code>{tags(from)}</Code> <span title={table ? "Table" : undefined}>{table ? "⇒" : "→"}</span>{" "}
    <Code>{tags(to)}</Code>
    {(left !== null || right !== null) && <>
      {" "}
      / {left !== null && <Code>{tags(left)}</Code>} _ {right !== null && <Code>{tags(right)}</Code>}
    </>}
  </>;
}

function LineContent({ line, onCall }: { line: PipelineLine; onCall: (name: string) => void }) {
  switch (line.kind) {
    case "blank":
      return null;
    case "comment":
      return <span className="pipeline-comment">{line.text}</span>;
    case "modifier":
      return <>
        <Tag minimal intent="warning">
          @{line.name}
        </Tag>
        {line.value !== null && <>
          {" "}
          <Code>{line.name === "flag" ? line.value : tags(line.value)}</Code>
        </>}
      </>;
    case "rule":
      return <RuleView rule={line.rule} table={line.table} />;
    case "call":
      return <>
        <Tag minimal intent="success">
          @call
        </Tag>{" "}
        <a onClick={() => onCall(line.name)}>{line.name}</a>
      </>;
    case "unicode":
      return <>
        <Tag minimal intent="success">
          @unicode
        </Tag>{" "}
        <Code>{line.form}</Code>
      </>;
    case "lowercase":
      return <>
        <Tag minimal intent="success">
          @lowercase
        </Tag>
      </>;
    case "syllabify":
      return <>
        <Tag minimal intent="success">
          @syllabify
        </Tag>{" "}
        <Code>{line.check}</Code>
      </>;
    case "invalid":
      return <Code>{line.text}</Code>;
  }
}

function ErrorList({ errors }: { errors: readonly PipelineError[] }) {
  return <Callout intent="danger" icon="error" title={plural(errors.length, "error")} className="pipeline-errors">
    <ul>
      {errors.map((e, i) => <li key={i}>
        {e.line !== undefined && <b>Line {e.line}: </b>}
        {e.message}
      </li>)}
    </ul>
  </Callout>;
}

interface PipelineViewProps {
  parsed: ParsedPipeline;
  errors: readonly PipelineError[];
  onCall: (name: string) => void;
}
function PipelineView({ parsed, errors, onCall }: PipelineViewProps) {
  const general = errors.filter((e) => e.line === undefined);
  if (parsed.lines.every((l) => l.kind === "blank")) {
    return <p className={Classes.TEXT_MUTED}>This pipeline is empty.</p>;
  }
  return <div className="pipeline-view">
    {general.length > 0 && <ErrorList errors={general} />}
    <div className="pipeline-lines">
      {parsed.lines.map((line) => {
        const lineErrors = errors.filter((e) => e.line === line.line);
        const failed = lineErrors.length > 0 ? " pipeline-line-failed" : "";
        return <Fragment key={line.line}>
          <span className={`pipeline-line-number${failed}`}>{line.line}</span>
          <div className={`pipeline-line${failed}`}>
            <LineContent line={line} onCall={onCall} />
            {lineErrors.map((e, i) => <div key={i} className="pipeline-error">
              {e.message}
            </div>)}
          </div>
        </Fragment>;
      })}
    </div>
  </div>;
}

interface PipelineEditorProps {
  name: string;
  source: string;
  parsed: ParsedPipeline | undefined;
  errors: readonly PipelineError[];
  editing: boolean;
  check: NameCheck;
  setEditing: (editing: boolean) => void;
  setSource: (source: string) => void;
  onRename: (name: string) => void;
  onDelete: () => void;
  onCall: (name: string) => void;
}
function PipelineEditor(props: PipelineEditorProps) {
  const { name, source, parsed, errors, editing, check, setEditing, setSource, onRename, onDelete, onCall } = props;
  const [confirming, setConfirming] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const validate = () => {
    if (errors.length > 0) {
      setShowErrors(true);
    } else {
      setShowErrors(false);
      setEditing(false);
    }
  };

  return <div className="pipeline-editor">
    <div className="pipeline-editor-header">
      <NameInput key={name} name={name} check={check} onRename={onRename} />
      {editing ? (
        <Button icon="tick" intent="success" text="Validate" onClick={validate} />
      ) : (
        <Button icon="edit" text="Edit" onClick={() => setEditing(true)} />
      )}
      <Button icon="trash" intent="danger" text="Delete pipeline" onClick={() => setConfirming(true)} />
    </div>
    {editing ? (
      <>
        {showErrors && errors.length > 0 && <ErrorList errors={errors} />}
        <TextArea
          className="pipeline-code pipeline-source"
          value={source}
          fill
          wrap="off"
          spellCheck={false}
          autoFocus
          rows={Math.max(source.split("\n").length + 2, 10)}
          onChange={(e) => setSource(e.currentTarget.value)}
        />
      </>
    ) : (
      parsed !== undefined && <PipelineView parsed={parsed} errors={errors} onCall={onCall} />
    )}
    <Alert
      isOpen={confirming}
      intent="danger"
      icon="trash"
      confirmButtonText="Delete"
      cancelButtonText="Cancel"
      canEscapeKeyCancel
      canOutsideClickCancel
      onCancel={() => setConfirming(false)}
      onConfirm={() => {
        setConfirming(false);
        onDelete();
      }}
    >
      <p>
        Delete the pipeline <Code>{name}</Code>? Until you save, <i>Forget changes</i> brings it back.
      </p>
    </Alert>
  </div>;
}

interface WordRun {
  readonly word: string;
  readonly start: string;
  readonly trace: Trace | null;
  readonly end: string | null;
  readonly error: Error | null;
}

function runWord(set: PipelineSet, name: string, word: string, flags: Flags, hooks: SoundChangeHooks | null): WordRun {
  let start = word;
  try {
    start = hooks === null ? word : hooks.initialize(word, flags);
    const trace = set.trace(name, start, flags);
    const end = hooks === null ? trace.result : hooks.finalize(trace.result, flags);
    return { word, start, trace, end, error: null };
  } catch (err) {
    return { word, start, trace: null, end: null, error: err instanceof Error ? err : new Error(String(err)) };
  }
}

interface PhraseRun {
  readonly pipeline: string;
  readonly hooks: boolean;
  readonly runs: readonly WordRun[];
  readonly end: string | null;
  readonly changes: number;
}

function hooksFor(name: string, hooks: SoundChangeHooks): SoundChangeHooks | null {
  return name === "sound_change" ? hooks : null;
}

function runPhrase(set: PipelineSet, name: string, phrase: string, flags: Flags, hooks: SoundChangeHooks): PhraseRun {
  const pipelineHooks = hooksFor(name, hooks);
  const runs = phrase
    .split(" ")
    .filter((w) => w !== "")
    .map((w) => runWord(set, name, w, flags, pipelineHooks));
  return {
    pipeline: name,
    hooks: pipelineHooks !== null,
    runs,
    end: runs.some((r) => r.end === null) ? null : runs.map((r) => r.end).join(" "),
    changes: runs.reduce((n, r) => n + (r.trace?.steps.length ?? 0), 0),
  };
}

function leafResults(steps: readonly TraceStep[]): string[] {
  return steps.flatMap((s) => (s.calls === undefined ? [s.result] : leafResults(s.calls)));
}

function wordKey(run: WordRun): string {
  return JSON.stringify([
    run.start,
    ...(run.trace === null ? [] : leafResults(run.trace.steps)),
    run.end,
    run.error?.message,
  ]);
}

function phraseKey(run: PhraseRun | null): string {
  return run === null ? "" : run.runs.map(wordKey).join("\n");
}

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
    const line = set.get(step.pipeline)?.lines[step.line - 1];
    return <Fragment key={i}>
      <span className="pipeline-line-number">
        {depth > 0 && <span className="pipeline-trace-pipeline">{step.pipeline}:</span>}
        {step.line}
      </span>
      <div className="pipeline-trace-line" style={{ paddingLeft: `${depth}rem` }}>
        {line !== undefined && <LineContent line={line} onCall={onCall} />}
      </div>
      <span className="pipeline-trace-result">{step.calls === undefined && step.result}</span>
      {step.calls !== undefined && <TraceRows steps={step.calls} set={set} depth={depth + 1} onCall={onCall} />}
    </Fragment>;
  });
}

function TraceNote({ label, result }: { label: string; result?: string }) {
  return <>
    <span />
    <i className={Classes.TEXT_MUTED}>{label}</i>
    <span className="pipeline-trace-result">{result}</span>
  </>;
}

interface WordTraceProps {
  run: WordRun;
  set: PipelineSet;
  hooks: boolean;
  note?: string;
  onCall: (name: string) => void;
}
function WordTrace({ run, set, hooks, note, onCall }: WordTraceProps) {
  const { word, start, trace, end, error } = run;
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
        {hooks && <TraceNote label="initialize" result={start} />}
        {trace !== null && <TraceRows steps={trace.steps} set={set} depth={0} onCall={onCall} />}
        {trace !== null && trace.steps.length === 0 && <TraceNote label="no changes" />}
        {hooks && trace !== null && end !== trace.result && <TraceNote label="finalize" result={end ?? ""} />}
      </div>
    )}
  </div>;
}

function PhraseTrace({ run, set, onCall }: { run: PhraseRun; set: PipelineSet; onCall: (name: string) => void }) {
  return run.runs.map((r, i) => <WordTrace key={i} run={r} set={set} hooks={run.hooks} onCall={onCall} />);
}

function DiffColumns({ saved, draft }: { saved: ReactNode; draft: ReactNode }) {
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
  hooks: boolean;
  onCall: (name: string) => void;
}
function WordDiff({ saved, draft, savedSet, draftSet, hooks, onCall }: WordDiffProps) {
  if (wordKey(saved) === wordKey(draft)) {
    return <WordTrace run={draft} set={draftSet} hooks={hooks} note="same as saved" onCall={onCall} />;
  }
  return <div className="pipeline-try-word">
    <DiffColumns
      saved={<WordTrace run={saved} set={savedSet} hooks={hooks} onCall={onCall} />}
      draft={<WordTrace run={draft} set={draftSet} hooks={hooks} onCall={onCall} />}
    />
  </div>;
}

interface FlagsBarProps {
  flags: Flags;
  flagNames: readonly string[];
  setFlag: (name: string, on: boolean) => void;
  addFlag: (name: string) => void;
}
function FlagsBar({ flags, flagNames, setFlag, addFlag }: FlagsBarProps) {
  const flagCheck = nameCheck(FLAG_NAME, "letters, digits and _", flagNames);
  return <div className="pipeline-flags">
    {flagNames.map((f) => <Checkbox
      key={f}
      inline
      label={f}
      checked={flags[f] === true}
      onChange={(e) => setFlag(f, e.currentTarget.checked)}
    />)}
    <NewName check={flagCheck} placeholder="Add a flag" onCreate={addFlag} />
  </div>;
}

type OldCode = LegacyPipeline["run"];

interface OldRun {
  readonly end: string | null;
  readonly error: string | null;
}

function runOld(run: OldCode, phrase: string | null, flags: Flags): OldRun {
  if (phrase === null) return { end: null, error: "The input pipeline failed." };
  try {
    const words = phrase.split(" ").filter((w) => w !== "");
    return { end: words.map((w) => run(w, flags)).join(" "), error: null };
  } catch (err) {
    return { end: null, error: err instanceof Error ? err.message : String(err) };
  }
}

function OldResult({ run }: { run: OldRun }) {
  return (
    run.end ?? <span className="pipeline-error" title={run.error ?? undefined}>
      error
    </span>
  );
}

function oldNote(old: OldRun, end: string | null): string {
  if (old.end !== null && old.end === end) return "same as old code";
  return `old code: ${old.end ?? `error (${old.error})`}`;
}

interface TryPanelProps {
  set: PipelineSet;
  name: string;
  savedSet: PipelineSet | null;
  oldCode: OldCode | null;
  hooks: SoundChangeHooks;
  blocked: string | null;
  input: string;
  setInput: (input: string) => void;
  flags: Flags;
  onCall: (name: string) => void;
}
function TryPanel(props: TryPanelProps) {
  const { set, savedSet, oldCode, name, hooks, blocked, input, setInput, flags, onCall } = props;
  const phrase = blocked === null ? runPhrase(set, name, input, flags, hooks) : null;
  const saved = phrase === null || savedSet === null ? null : runPhrase(savedSet, name, input, flags, hooks);
  const runs = phrase?.runs ?? [];
  const end = runs.map((r) => r.end ?? "?").join(" ");
  const old = phrase === null || oldCode === null ? null : runOld(oldCode, input, flags);

  const traces = (phrase: PhraseRun) => {
    if (oldCode !== null) {
      return phrase.runs.map((r, i) => <WordTrace
        key={i}
        run={r}
        set={set}
        hooks={phrase.hooks}
        note={oldNote(runOld(oldCode, r.word, flags), r.end)}
        onCall={onCall}
      />);
    }
    if (saved !== null && savedSet !== null) {
      return phrase.runs.map((r, i) => <WordDiff
        key={i}
        saved={saved.runs[i]}
        draft={r}
        savedSet={savedSet}
        draftSet={set}
        hooks={phrase.hooks}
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
      {old !== null ? (
        <span className={`pipeline-try-note ${Classes.TEXT_MUTED}`}>{oldNote(old, phrase?.end ?? null)}</span>
      ) : (
        saved !== null &&
        phraseKey(saved) !== phraseKey(phrase) && <span className={`pipeline-try-note ${Classes.TEXT_MUTED}`}>
          saved: {saved.runs.map((r) => r.end ?? "?").join(" ")}
        </span>
      )}
    </p>}
    {phrase !== null && traces(phrase)}
  </div>;
}

interface RowInput {
  readonly key: string;
  readonly text: string;
}

interface ResultRow {
  readonly key: string;
  readonly word: string;
  readonly input: PhraseRun | null;
  readonly output: PhraseRun | null;
}

function runRow(
  set: PipelineSet,
  name: string,
  source: string | null,
  { key, text: word }: RowInput,
  flags: Flags,
  hooks: SoundChangeHooks,
): ResultRow {
  const input = source === null ? null : runPhrase(set, source, word, flags, hooks);
  const text = input === null ? word : input.end;
  const output = text === null ? null : runPhrase(set, name, text, flags, hooks);
  return { key, word, input, output };
}

function rowText(row: ResultRow): string | null {
  return row.input === null ? row.word : row.input.end;
}

function shownRun(row: ResultRow): PhraseRun {
  return row.output ?? row.input!;
}

function changesLabel(row: ResultRow): ReactNode {
  const run = shownRun(row);
  if (run.end === null) {
    return <span className="pipeline-error">{row.output === null ? `error in ${run.pipeline}` : "error"}</span>;
  }
  return run.changes === 0 ? <i>no changes</i> : plural(run.changes, "change");
}

interface ChangesLinkProps {
  row: ResultRow;
  set: PipelineSet;
  onCall: (name: string) => void;
}
function ChangesLink({ row, set, onCall }: ChangesLinkProps) {
  const run = shownRun(row);
  if (run.end !== null && run.changes === 0) return <i className={Classes.TEXT_MUTED}>no changes</i>;
  return <Popover
    interactionKind="click"
    placement="top-end"
    popoverClassName="pipeline-popover"
    content={<PhraseTrace run={run} set={set} onCall={onCall} />}
  >
    <a>{changesLabel(row)}</a>
  </Popover>;
}

interface DiffLinkProps {
  saved: ResultRow;
  draft: ResultRow;
  savedSet: PipelineSet;
  draftSet: PipelineSet;
  onCall: (name: string) => void;
}
function DiffLink({ saved, draft, savedSet, draftSet, onCall }: DiffLinkProps) {
  const savedRun = shownRun(saved);
  const draftRun = shownRun(draft);
  return <Popover
    interactionKind="click"
    placement="top-end"
    popoverClassName="pipeline-popover"
    content={
      <DiffColumns
        saved={<PhraseTrace run={savedRun} set={savedSet} onCall={onCall} />}
        draft={<PhraseTrace run={draftRun} set={draftSet} onCall={onCall} />}
      />
    }
  >
    <a>
      <div className="pipeline-saved">{changesLabel(saved)}</div>
      <div>{changesLabel(draft)}</div>
    </a>
  </Popover>;
}

function Result({ run }: { run: PhraseRun | null }) {
  if (run === null) return null;
  return run.end ?? <span className="pipeline-error">?</span>;
}

function Compared({ before, after }: { before: ReactNode; after: ReactNode }) {
  return <>
    <div className="pipeline-saved">{before}</div>
    <div>{after}</div>
  </>;
}

interface ResultsTableProps {
  inputs: readonly RowInput[];
  set: PipelineSet;
  savedSet: PipelineSet | null;
  name: string;
  source: string | null;
  sourceValue: string;
  oldInputsLabel: string | null;
  pipelines: Named<string>;
  setSource: (value: string) => void;
  hasOldCode: boolean;
  compareOld: boolean;
  setCompareOld: (compare: boolean) => void;
  oldCode: OldCode | null;
  flags: Flags;
  hooks: SoundChangeHooks;
  note: string | null;
  onCall: (name: string) => void;
}
const ResultsTable = memo(function ResultsTable(props: ResultsTableProps) {
  const { inputs, set, savedSet, name, source, sourceValue, oldInputsLabel, pipelines, setSource } = props;
  const { hasOldCode, compareOld, setCompareOld, oldCode, flags, hooks, note, onCall } = props;
  const [ignoreNoChanges, setIgnoreNoChanges] = useState(false);
  const [limit, setLimit] = useState(PAGE_ROWS);
  const [limitFor, setLimitFor] = useState({ inputs, name });
  if (limitFor.inputs !== inputs || limitFor.name !== name) {
    setLimitFor({ inputs, name });
    setLimit(PAGE_ROWS);
  }

  const rows = useMemo(
    () => inputs.map((i) => runRow(set, name, source, i, flags, hooks)),
    [inputs, set, name, source, flags, hooks],
  );
  const savedRows = useMemo(
    () => (savedSet === null ? null : inputs.map((i) => runRow(savedSet, name, source, i, flags, hooks))),
    [inputs, savedSet, name, source, flags, hooks],
  );
  const oldDiffering = useMemo(
    () =>
      oldCode === null
        ? null
        : rows
            .map((row) => ({ row, old: runOld(oldCode, rowText(row), flags) }))
            .filter(({ row, old }) => old.end === null || old.end !== row.output?.end),
    [rows, oldCode, flags],
  );
  const differing = useMemo(
    () =>
      savedRows === null
        ? null
        : rows
            .map((draft, i) => ({ draft, saved: savedRows[i] }))
            .filter(
              ({ draft, saved }) =>
                phraseKey(draft.input) !== phraseKey(saved.input) ||
                phraseKey(draft.output) !== phraseKey(saved.output),
            ),
    [rows, savedRows],
  );

  const visible = ignoreNoChanges
    ? rows.filter((r) => r.output === null || r.output.end === null || r.output.changes > 0)
    : rows;
  const total = (oldDiffering ?? differing ?? visible).length;

  return <div className="pipeline-results">
    <div className="pipeline-results-controls">
      <FormGroup inline label="Input" className="pipeline-results-input">
        <HTMLSelect value={sourceValue} onChange={(e) => setSource(e.currentTarget.value)}>
          <option value="">Dictionary</option>
          {oldInputsLabel !== null && <option value={OLD_INPUTS}>{oldInputsLabel}</option>}
          {Object.keys(pipelines)
            .filter((n) => n !== name)
            .map((n) => <option key={n} value={n}>
              Output of {n}
            </option>)}
        </HTMLSelect>
      </FormGroup>
      {hasOldCode && <Checkbox
        inline
        checked={compareOld}
        label="Compare with old code"
        onChange={(e) => setCompareOld(e.currentTarget.checked)}
      />}
      {differing === null && oldDiffering === null && <Checkbox
        inline
        checked={ignoreNoChanges}
        labelElement={
          <>
            Ignore <i>no changes</i>
          </>
        }
        onChange={(e) => setIgnoreNoChanges(e.currentTarget.checked)}
      />}
    </div>
    {note !== null && <p className={Classes.TEXT_MUTED}>{note}</p>}
    {oldDiffering !== null && <p className="pipeline-results-mode">
      {oldDiffering.length === 0
        ? `None of the ${plural(rows.length, "word")} differ from the old code.`
        : `${oldDiffering.length} of ${plural(rows.length, "word")} differ from the old code.`}
    </p>}
    {differing !== null && <p className="pipeline-results-mode">
      {differing.length === 0
        ? `None of the ${plural(rows.length, "word")} differ from the saved pipelines.`
        : `${differing.length} of ${plural(rows.length, "word")} differ from the saved pipelines.`}
    </p>}
    <div className="pipeline-results-scroll">
      <HTMLTable compact striped className="pipeline-results-table">
        <thead>
          <tr>
            <th>Word</th>
            {source !== null && <th>{source}</th>}
            <th>Changes</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          {oldDiffering !== null
            ? oldDiffering.slice(0, limit).map(({ row, old }) => <tr key={row.key}>
                <td>{row.word}</td>
                {source !== null && <td>
                  <Result run={row.input} />
                </td>}
                <td>
                  <ChangesLink row={row} set={set} onCall={onCall} />
                </td>
                <td>
                  <Compared before={<OldResult run={old} />} after={<Result run={row.output} />} />
                </td>
              </tr>)
            : differing === null
              ? visible.slice(0, limit).map((row) => <tr key={row.key}>
                  <td>{row.word}</td>
                  {source !== null && <td>
                    <Result run={row.input} />
                  </td>}
                  <td>
                    <ChangesLink row={row} set={set} onCall={onCall} />
                  </td>
                  <td>
                    <Result run={row.output} />
                  </td>
                </tr>)
              : differing.slice(0, limit).map(({ saved, draft }) => <tr key={draft.key}>
                  <td>{draft.word}</td>
                  {source !== null && <td>
                    {saved.input?.end === draft.input?.end ? (
                      <Result run={draft.input} />
                    ) : (
                      <Compared before={<Result run={saved.input} />} after={<Result run={draft.input} />} />
                    )}
                  </td>}
                  <td>
                    <DiffLink saved={saved} draft={draft} savedSet={savedSet!} draftSet={set} onCall={onCall} />
                  </td>
                  <td>
                    <Compared before={<Result run={saved.output} />} after={<Result run={draft.output} />} />
                  </td>
                </tr>)}
        </tbody>
      </HTMLTable>
    </div>
    {total > limit && <div className="pipeline-results-more">
      <span className={Classes.TEXT_MUTED}>
        Showing {limit} of {plural(total, "row")}.
      </span>
      <Button
        text={`Show ${Math.min(PAGE_ROWS, total - limit)} more`}
        variant="minimal"
        intent="primary"
        onClick={() => setLimit((l) => l + PAGE_ROWS)}
      />
    </div>}
  </div>;
});

function Status({ modified, errors }: { modified: boolean; errors: number }) {
  if (!modified && errors === 0) return null;
  return <span className="pipelines-status">
    {errors > 0 && <Tag intent="danger" round minimal title={plural(errors, "error")}>
      {errors}
    </Tag>}
    {modified && <Icon icon="dot" intent="warning" title="Unsaved changes" />}
  </span>;
}

function Content({ saved, legacySoundChange }: { saved: PipelinesConfig; legacySoundChange: SoundChangeConfig }) {
  const [draft, setDraft] = useState(saved);
  const [generation, setGeneration] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<ReadonlySet<string>>(new Set());
  const [confirmForget, setConfirmForget] = useState(false);
  const [tryInput, setTryInput] = useState("");
  const [flags, setFlags] = useState<Flags>({});
  const [extraFlags, setExtraFlags] = useState<readonly string[]>([]);
  const [sources, setSources] = useState<Named<string>>({});
  const [compareOld, setCompareOld] = useState(false);
  const [saving, runSave] = useAction();
  const { refresh, config, entries } = useData();
  const { api, legacyPipelines } = useSite();
  const legacyCode = useMemo(() => legacyPipelines(config), [legacyPipelines, config]);

  const dirty = !sameConfig(draft, saved);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = useMemo(() => new PipelineSet(draft), [draft]);
  const savedSet = useMemo(() => new PipelineSet(saved), [saved]);
  const errorsFor = (name: string) => set.errors.filter((e) => e.pipeline === name);
  const groupErrors = set.errors.filter(
    (e) => e.pipeline === undefined && e.check === undefined && e.table === undefined,
  );
  const tableErrors = set.errors.filter((e) => e.table !== undefined);
  const checkErrors = set.errors.filter((e) => e.check !== undefined);
  const names = Object.keys(draft.pipelines);
  const current = selected !== null && selected in draft.pipelines ? selected : null;
  const pipelineCheck = nameCheck(PIPELINE_NAME, "letters, digits and _", names);
  const canImport =
    names.length === 0 &&
    Object.keys(draft.groups).length === 0 &&
    Object.keys(tablesOf(draft)).length === 0 &&
    legacySoundChange.changes.length > 0;
  const oldCode = current === null ? undefined : legacyCode[current];
  const oldInputs = oldCode?.inputs;
  const chosen = current === null ? "" : (sources[current] ?? (oldInputs === undefined ? "" : OLD_INPUTS));
  const source = chosen !== current && chosen in draft.pipelines ? chosen : null;
  const useOldInputs = chosen === OLD_INPUTS && oldInputs !== undefined;
  const sourceValue = source ?? (useOldInputs ? OLD_INPUTS : "");
  const compareWithOld = compareOld && oldCode !== undefined;
  const withoutPipeline = Object.keys(legacyCode).filter((n) => !(n in draft.pipelines));

  const rowInputs = useMemo(
    () =>
      useOldInputs
        ? [...new Set(oldInputs.words(entries))].filter((w) => w !== "").map((w) => ({ key: w, text: w }))
        : entries.map((e) => ({ key: e.hash, text: e.sol })),
    [useOldInputs, oldInputs, entries],
  );
  const flagNames = [...set.flags, ...extraFlags.filter((f) => !set.flags.includes(f))];
  const blocked =
    current === null
      ? null
      : editing.has(current)
        ? "Validate the pipeline to try it."
        : set.errors.length > 0
          ? `Fix ${plural(set.errors.length, "error")} to try the pipeline.`
          : null;

  const selectPipeline = useCallback((name: string) => set.has(name) && setSelected(name), [set]);
  const setSource = useCallback(
    (value: string) => current !== null && setSources((all) => ({ ...all, [current]: value })),
    [current],
  );

  const comparison = ((): { savedSet: PipelineSet | null; note: string | null } => {
    if (current === null || sameSource(saved, draft)) return { savedSet: null, note: null };
    const missing = [current, ...(source === null ? [] : [source])].find((n) => !savedSet.has(n));
    if (missing !== undefined) {
      return { savedSet: null, note: `Not comparing with the saved pipelines, which have no ${missing}.` };
    }
    if (savedSet.errors.length > 0) {
      return { savedSet: null, note: "Not comparing with the saved pipelines, which have errors." };
    }
    return { savedSet, note: null };
  })();

  const isModified = (name: string) =>
    saved.pipelines[name] !== draft.pipelines[name] || saved.enabled.includes(name) !== draft.enabled.includes(name);

  const setPipelineEditing = (name: string, on: boolean) =>
    setEditing((e) => new Set(on ? [...e, name] : [...e].filter((i) => i !== name)));

  const createPipeline = (name: string) => {
    setDraft((d) => ({ ...d, pipelines: { ...d.pipelines, [name]: "" } }));
    setPipelineEditing(name, true);
    setSelected(name);
  };

  const renamePipeline = (from: string, to: string) => {
    setDraft((d) => ({
      ...d,
      pipelines: renameKey(d.pipelines, from, to),
      enabled: d.enabled.map((i) => (i === from ? to : i)),
      checks: Object.fromEntries(
        Object.entries(checksOf(d)).map(([k, c]) => [k, c.input === from ? { ...c, input: to } : c]),
      ),
    }));
    setEditing((e) => new Set([...e].map((i) => (i === from ? to : i))));
    setSources((s) =>
      Object.fromEntries(Object.entries(s).map(([k, v]) => [k === from ? to : k, v === from ? to : v])),
    );
    setSelected(to);
  };

  const deletePipeline = (name: string) => {
    setDraft((d) => ({ ...d, pipelines: withoutKey(d.pipelines, name), enabled: d.enabled.filter((i) => i !== name) }));
    setPipelineEditing(name, false);
    setSelected(null);
  };

  const setEnabled = (name: string, enabled: boolean) =>
    setDraft((d) => ({
      ...d,
      enabled: enabled ? [...d.enabled.filter((i) => i !== name), name] : d.enabled.filter((i) => i !== name),
    }));

  const runImport = () => {
    setDraft((d) => ({ ...d, ...importLegacySoundChange(legacySoundChange) }));
    setGeneration((g) => g + 1);
    setSelected("sound_change");
  };

  const forget = () => {
    setConfirmForget(false);
    setDraft(saved);
    setEditing(new Set());
    setGeneration((g) => g + 1);
  };

  const save = () =>
    runSave(async () => {
      await api.lang<string>("/config/pipelines", "POST", JSON.stringify(draft));
      await refresh();
      showSuccess("Pipelines saved!");
    });

  return <PendingFieldset pending={saving}>
    <div className="pipelines">
      <aside className="pipelines-sidebar">
        <Button
          text="Save"
          icon="cloud-upload"
          intent="primary"
          fill
          disabled={!dirty || set.errors.length > 0}
          loading={saving}
          onClick={save}
        />
        {dirty && set.errors.length > 0 && <p className="pipelines-save-blocked">
          Fix {plural(set.errors.length, "error")} to save.
        </p>}
        <Button
          text="Forget changes"
          icon="trash"
          intent="danger"
          fill
          disabled={!dirty}
          onClick={() => setConfirmForget(true)}
        />
        <div className="pipelines-nav">
          <Button
            alignText="start"
            fill
            icon="variable"
            text="Groups"
            active={current === null && selected !== CHECKS && selected !== TABLES}
            endIcon={
              <Status
                modified={JSON.stringify(draft.groups) !== JSON.stringify(saved.groups)}
                errors={groupErrors.length}
              />
            }
            onClick={() => setSelected(null)}
          />
          <Button
            alignText="start"
            fill
            icon="th"
            text="Tables"
            active={selected === TABLES}
            endIcon={
              <Status
                modified={JSON.stringify(tablesOf(draft)) !== JSON.stringify(tablesOf(saved))}
                errors={tableErrors.length}
              />
            }
            onClick={() => setSelected(TABLES)}
          />
          <Button
            alignText="start"
            fill
            icon="tick-circle"
            text="Checks"
            active={selected === CHECKS}
            endIcon={
              <Status
                modified={JSON.stringify(checksOf(draft)) !== JSON.stringify(checksOf(saved))}
                errors={checkErrors.length}
              />
            }
            onClick={() => setSelected(CHECKS)}
          />
          <div className={`pipelines-nav-heading ${Classes.TEXT_MUTED}`}>Pipelines</div>
          {names.map((name) => <div className="pipelines-nav-row" key={name}>
            <Button
              alignText="start"
              fill
              icon="flow-linear"
              text={name}
              active={current === name}
              endIcon={<Status modified={isModified(name)} errors={errorsFor(name).length} />}
              onClick={() => setSelected(name)}
            />
            <Switch
              className="pipelines-enabled"
              innerLabel="off"
              innerLabelChecked="on"
              aria-label={`Enable ${name}`}
              checked={draft.enabled.includes(name)}
              onChange={(e) => setEnabled(name, e.currentTarget.checked)}
            />
          </div>)}
          {names.length === 0 && <p className={Classes.TEXT_MUTED}>No pipelines yet.</p>}
        </div>
        <NewName check={pipelineCheck} placeholder="New pipeline" onCreate={createPipeline} />
        {withoutPipeline.length > 0 && <div className="pipelines-candidates">
          <span className={Classes.TEXT_MUTED}>Old code with no pipeline yet:</span>
          {withoutPipeline.map((n) => <Tag key={n} minimal interactive icon="plus" onClick={() => createPipeline(n)}>
            {n}
          </Tag>)}
        </div>}
        {canImport && <Button text="Import from sound_change" icon="import" fill onClick={runImport} />}
      </aside>
      <div className="pipelines-main">
        {selected === CHECKS ? (
          <div className="pipeline-workspace">
            <ChecksEditor
              checks={checksOf(draft)}
              errors={checkErrors}
              pipelines={names}
              generation={generation}
              setChecks={(checks) => setDraft((d) => ({ ...d, checks }))}
            />
            <ChecksPanel set={set} hooks={config.soundChangeHooks} />
          </div>
        ) : selected === TABLES ? (
          <TablesEditor
            tables={tablesOf(draft)}
            errors={tableErrors}
            generation={generation}
            setTables={(tables) => setDraft((d) => ({ ...d, tables }))}
          />
        ) : current === null ? (
          <GroupsEditor
            groups={draft.groups}
            errors={groupErrors}
            generation={generation}
            setGroups={(groups) => setDraft((d) => ({ ...d, groups }))}
          />
        ) : (
          <div className="pipeline-workspace">
            <PipelineEditor
              key={`${generation}:${current}`}
              name={current}
              source={draft.pipelines[current]}
              parsed={set.get(current)}
              errors={errorsFor(current)}
              editing={editing.has(current)}
              check={pipelineCheck}
              setEditing={(on) => setPipelineEditing(current, on)}
              setSource={(source) => setDraft((d) => ({ ...d, pipelines: { ...d.pipelines, [current]: source } }))}
              onRename={(to) => renamePipeline(current, to)}
              onDelete={() => deletePipeline(current)}
              onCall={(name) => set.has(name) && setSelected(name)}
            />
            <div className="pipeline-output">
              <FlagsBar
                flags={flags}
                flagNames={flagNames}
                setFlag={(name, on) => setFlags((f) => (on ? { ...f, [name]: true } : withoutKey(f, name)))}
                addFlag={(name) => setExtraFlags((f) => [...f, name])}
              />
              <TryPanel
                set={set}
                savedSet={compareWithOld ? null : comparison.savedSet}
                oldCode={compareWithOld ? oldCode.run : null}
                name={current}
                hooks={config.soundChangeHooks}
                blocked={blocked}
                input={tryInput}
                setInput={setTryInput}
                flags={flags}
                onCall={(name) => set.has(name) && setSelected(name)}
              />
              <Divider className="pipeline-output-divider" />
              {blocked === null && <ResultsTable
                inputs={rowInputs}
                set={set}
                savedSet={compareWithOld ? null : comparison.savedSet}
                name={current}
                source={source}
                sourceValue={sourceValue}
                oldInputsLabel={oldInputs?.label ?? null}
                pipelines={draft.pipelines}
                setSource={setSource}
                hasOldCode={oldCode !== undefined}
                compareOld={compareOld}
                setCompareOld={setCompareOld}
                oldCode={compareWithOld ? oldCode.run : null}
                flags={flags}
                hooks={config.soundChangeHooks}
                note={compareWithOld ? null : comparison.note}
                onCall={selectPipeline}
              />}
            </div>
          </div>
        )}
      </div>
    </div>
    <Alert
      isOpen={confirmForget}
      intent="danger"
      icon="trash"
      confirmButtonText="Forget changes"
      cancelButtonText="Cancel"
      canEscapeKeyCancel
      canOutsideClickCancel
      onCancel={() => setConfirmForget(false)}
      onConfirm={forget}
    >
      <p>Forget every unsaved change to the pipelines?</p>
    </Alert>
    <Alert
      isOpen={blocker.state === "blocked"}
      intent="danger"
      confirmButtonText="Leave"
      cancelButtonText="Stay"
      onCancel={() => blocker.reset?.()}
      onConfirm={() => blocker.proceed?.()}
    >
      <p>The pipelines have unsaved changes. Leave the page and lose them?</p>
    </Alert>
  </PendingFieldset>;
}

export default function PipelinesPage() {
  const { config } = useData();
  const saved = useMemo(() => configOrEmpty(config.config.pipelines, DEFAULT_PIPELINES), [config.config.pipelines]);
  const legacySoundChange = configOrEmpty(config.config.sound_change, DEFAULT_SOUND_CHANGE);

  return <div className="page-content">
    <Content saved={saved} legacySoundChange={legacySoundChange} />
  </div>;
}
