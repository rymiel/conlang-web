import { Checkbox, Classes, FormGroup, HTMLSelect, HTMLTable, PopoverNext as Popover } from "@blueprintjs/core";
import { memo, ReactNode, useMemo, useState } from "react";

import {
  cachedRows,
  compareRows,
  comparisonSummary,
  hasChanges,
  pairSubs,
  PhraseRun,
  subInput,
  SubRow,
} from "../../lang/pipeline/preview";
import { Flags } from "../../lang/pipeline/run";
import { PipelineSet } from "../../lang/pipeline/set";
import { RowInput } from "../../site/types";
import { plural } from "../../util";
import { MoreRows, PAGE_ROWS } from "./shared";
import { DiffColumns, PhraseTrace } from "./trace";

function changesLabel(sub: SubRow & { run: PhraseRun }): ReactNode {
  if (sub.kind === "callerError") return <span className="pipeline-error">error in {sub.run.pipeline}</span>;
  if (sub.run.end === null) return <span className="pipeline-error">error</span>;
  return sub.run.changes === 0 ? <i>no changes</i> : plural(sub.run.changes, "change");
}

interface ChangesLinkProps {
  sub: SubRow;
  set: PipelineSet;
  onCall: (name: string) => void;
}
function ChangesLink({ sub, set, onCall }: ChangesLinkProps) {
  if (sub.kind === "notCalled") return <i className={Classes.TEXT_MUTED}>not called</i>;
  if (sub.run.end !== null && sub.run.changes === 0) return <i className={Classes.TEXT_MUTED}>no changes</i>;
  return <Popover
    interactionKind="click"
    placement="top-end"
    popoverClassName="pipeline-popover"
    content={<PhraseTrace run={sub.run} set={set} onCall={onCall} />}
  >
    <a>{changesLabel(sub)}</a>
  </Popover>;
}

interface DiffLinkProps {
  saved: SubRow;
  draft: SubRow;
  savedSet: PipelineSet;
  draftSet: PipelineSet;
  onCall: (name: string) => void;
}
function DiffLink({ saved, draft, savedSet, draftSet, onCall }: DiffLinkProps) {
  if (saved.kind === "notCalled" || draft.kind === "notCalled") {
    return <Compared
      before={<ChangesLink sub={saved} set={savedSet} onCall={onCall} />}
      after={<ChangesLink sub={draft} set={draftSet} onCall={onCall} />}
    />;
  }
  return <Popover
    interactionKind="click"
    placement="top-end"
    popoverClassName="pipeline-popover"
    content={
      <DiffColumns
        saved={<PhraseTrace run={saved.run} set={savedSet} onCall={onCall} />}
        draft={<PhraseTrace run={draft.run} set={draftSet} onCall={onCall} />}
      />
    }
  >
    <a>
      <div className="pipeline-saved">{changesLabel(saved)}</div>
      <div>{changesLabel(draft)}</div>
    </a>
  </Popover>;
}

function Result({ end }: { end: string | null }) {
  return end ?? <span className="pipeline-error">?</span>;
}

function SubResult({ sub }: { sub: SubRow }) {
  return sub.kind === "run" ? <Result end={sub.run.end} /> : null;
}

function Compared({ before, after }: { before: ReactNode; after: ReactNode }) {
  return <>
    <div className="pipeline-saved">{before}</div>
    <div>{after}</div>
  </>;
}

function SameOrCompared({ before, after, same }: { before: ReactNode; after: ReactNode; same: boolean }) {
  return same ? after : <Compared before={before} after={after} />;
}

interface SubCellsProps {
  sub: SubRow;
  step: boolean;
  set: PipelineSet;
  className?: string;
  onCall: (name: string) => void;
}
function SubCells({ sub, step, set, className, onCall }: SubCellsProps) {
  return <>
    {step && <td className={className}>{subInput(sub)}</td>}
    <td className={className}>
      <ChangesLink sub={sub} set={set} onCall={onCall} />
    </td>
    <td className={className}>
      <SubResult sub={sub} />
    </td>
  </>;
}

interface DiffCellsProps {
  saved: SubRow | null;
  draft: SubRow | null;
  step: boolean;
  savedSet: PipelineSet;
  draftSet: PipelineSet;
  onCall: (name: string) => void;
}
function DiffCells({ saved, draft, step, savedSet, draftSet, onCall }: DiffCellsProps) {
  if (saved === null) return <SubCells sub={draft!} step={step} set={draftSet} onCall={onCall} />;
  if (draft === null) {
    return <SubCells sub={saved} step={step} set={savedSet} className="pipeline-saved" onCall={onCall} />;
  }
  return <>
    {step && <td>
      <SameOrCompared before={subInput(saved)} after={subInput(draft)} same={subInput(saved) === subInput(draft)} />
    </td>}
    <td>
      <DiffLink saved={saved} draft={draft} savedSet={savedSet} draftSet={draftSet} onCall={onCall} />
    </td>
    <td>
      <Compared before={<SubResult sub={saved} />} after={<SubResult sub={draft} />} />
    </td>
  </>;
}

interface RowGroupProps {
  word: string;
  odd: boolean;
  lines: readonly ReactNode[];
  end?: ReactNode;
}
function RowGroup({ word, odd, lines, end }: RowGroupProps) {
  const classes = (i: number) =>
    [odd && "pipeline-results-odd", i > 0 && "pipeline-results-subrow"].filter(Boolean).join(" ") || undefined;
  return lines.map((cells, i) => <tr key={i} className={classes(i)}>
    {i === 0 && <td rowSpan={lines.length} className="pipeline-results-word">
      {word}
    </td>}
    {cells}
    {i === 0 && end !== undefined && <td rowSpan={lines.length}>{end}</td>}
  </tr>);
}

interface ResultsTableProps {
  inputs: readonly RowInput[];
  set: PipelineSet;
  savedSet: PipelineSet | null;
  name: string;
  caller: string | null;
  callers: readonly (string | null)[];
  setCaller: (value: string) => void;
  flags: Flags;
  note: string | null;
  resultsOnly: boolean;
  setResultsOnly: (value: boolean) => void;
  onCall: (name: string) => void;
}
export const ResultsTable = memo(function ResultsTable(props: ResultsTableProps) {
  const { inputs, set, savedSet, name, caller, callers, setCaller, flags, note, resultsOnly, setResultsOnly, onCall } =
    props;
  const step = caller !== null;
  const [ignoreNoChanges, setIgnoreNoChanges] = useState(false);
  const [limit, setLimit] = useState(PAGE_ROWS);
  const [limitFor, setLimitFor] = useState({ inputs, name, caller });
  if (limitFor.inputs !== inputs || limitFor.name !== name || limitFor.caller !== caller) {
    setLimitFor({ inputs, name, caller });
    setLimit(PAGE_ROWS);
  }

  const rowsFor = useMemo(() => cachedRows(set, name, inputs, flags), [set, name, inputs, flags]);
  const savedRowsFor = useMemo(() => cachedRows(savedSet, name, inputs, flags), [savedSet, name, inputs, flags]);
  const comparisons = useMemo(() => {
    if (savedSet === null) return null;
    return new Map(
      callers.map((c) => {
        const saved = savedRowsFor(c);
        return [c, saved === null ? null : compareRows(rowsFor(c)!, saved, c !== null, resultsOnly)];
      }),
    );
  }, [savedSet, callers, rowsFor, savedRowsFor, resultsOnly]);
  const rows = rowsFor(caller)!;
  const comparison = comparisons?.get(caller) ?? null;

  const visible = ignoreNoChanges ? rows.filter(hasChanges) : rows;
  const total = (comparison?.differing ?? visible).length;
  const optionLabel = (c: string | null) => {
    const label = c ?? "Direct";
    if (comparisons === null) return label;
    const counted = comparisons.get(c);
    return `${label} (${counted == null ? "new" : counted.changed})`;
  };

  return <div className="pipeline-results">
    <div className="pipeline-results-controls">
      {(callers.length > 1 || step) && <FormGroup inline label="Caller" className="pipeline-results-input">
        <HTMLSelect value={caller ?? ""} onChange={(e) => setCaller(e.currentTarget.value)}>
          {callers.map((c) => <option key={c ?? ""} value={c ?? ""}>
            {optionLabel(c)}
          </option>)}
        </HTMLSelect>
      </FormGroup>}
      {comparison === null && <Checkbox
        inline
        checked={ignoreNoChanges}
        labelElement={
          <>
            Ignore <i>no changes</i>
          </>
        }
        onChange={(e) => setIgnoreNoChanges(e.currentTarget.checked)}
      />}
      {comparisons !== null && <Checkbox
        inline
        checked={resultsOnly}
        label="Compare results only"
        onChange={(e) => setResultsOnly(e.currentTarget.checked)}
      />}
    </div>
    {note !== null && <p className={Classes.TEXT_MUTED}>{note}</p>}
    {comparisons !== null && <p className="pipeline-summary">{comparisonSummary(comparisons, caller, resultsOnly)}</p>}
    <div className="pipeline-results-scroll">
      <HTMLTable compact className="pipeline-results-table">
        <thead>
          <tr>
            <th>Word</th>
            {step && <th>Input</th>}
            <th>Changes</th>
            <th>{step ? "Output" : "Result"}</th>
            {step && <th>{caller}</th>}
          </tr>
        </thead>
        <tbody>
          {comparison === null
            ? visible
                .slice(0, limit)
                .map((row, i) => <RowGroup
                  key={row.key}
                  word={row.word}
                  odd={i % 2 === 0}
                  lines={row.subs.map((sub, j) => <SubCells key={j} sub={sub} step={step} set={set} onCall={onCall} />)}
                  end={step ? <Result end={row.end ?? null} /> : undefined}
                />)
            : comparison.differing
                .slice(0, limit)
                .map(({ saved, draft }, i) => <RowGroup
                  key={draft.key}
                  word={draft.word}
                  odd={i % 2 === 0}
                  lines={pairSubs(saved, draft).map(([s, d], j) => <DiffCells
                    key={j}
                    saved={s}
                    draft={d}
                    step={step}
                    savedSet={savedSet!}
                    draftSet={set}
                    onCall={onCall}
                  />)}
                  end={
                    step ? (
                      <SameOrCompared
                        before={<Result end={saved.end ?? null} />}
                        after={<Result end={draft.end ?? null} />}
                        same={saved.end === draft.end}
                      />
                    ) : undefined
                  }
                />)}
        </tbody>
      </HTMLTable>
    </div>
    <MoreRows limit={limit} total={total} unit="row" onMore={() => setLimit((l) => l + PAGE_ROWS)} />
  </div>;
});
