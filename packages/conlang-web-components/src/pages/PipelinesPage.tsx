import { Alert, Button, Callout, Classes, Code, Divider, FormGroup, HTMLSelect, Icon, Tag } from "@blueprintjs/core";
import { useCallback, useDeferredValue, useEffect, useId, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { useDiscardGuard } from "../components/editSession";
import PendingFieldset from "../components/PendingFieldset";
import { ChecksEditor, ChecksPanel } from "../components/pipeline/checks";
import { GroupsEditor, TablesEditor } from "../components/pipeline/data";
import { FlagsEditor } from "../components/pipeline/flags";
import { ResultsTable } from "../components/pipeline/results";
import { nameCheck, Named, NewName, renameKey, withoutKey } from "../components/pipeline/shared";
import { PipelineEditor } from "../components/pipeline/source";
import { FlagsBar, TryPanel } from "../components/pipeline/trace";
import { configOrEmpty } from "../config";
import { GenerationInstance } from "../lang/generation";
import { DEFAULT_PIPELINES, PIPELINE_NAME, PipelinesConfig } from "../lang/pipeline/config";
import { entryPoints } from "../lang/pipeline/preview";
import { Flags } from "../lang/pipeline/run";
import { PipelineSet } from "../lang/pipeline/set";
import { useAction } from "../site/action";
import { useData, useSite } from "../site/context";
import { generatedSample } from "../site/generate";
import { showSuccess } from "../site/toast";
import { Entry, PipelineInputs } from "../site/types";
import { plural, sameFields, uri } from "../util";

type Config = Required<PipelinesConfig>;

/** What the main area shows: one of the shared parts of the key, or a pipeline. */
type View = "groups" | "tables" | "checks" | "flags" | { readonly pipeline: string };

/** `/pipelines` shows the groups; the other parts are under `-`. */
function viewPath(view: View): string {
  if (view === "groups") return "/pipelines";
  if (typeof view === "string") return `/pipelines/-/${view}`;
  return uri`/pipelines/${view.pipeline}`;
}

function pathView(path: string): View {
  if (path === "") return "groups";
  if (path === "-/tables") return "tables";
  if (path === "-/checks") return "checks";
  if (path === "-/flags") return "flags";
  return { pipeline: path };
}

function sameConfig(a: Config, b: Config): boolean {
  return (
    sameFields(a.groups, b.groups) &&
    sameFields(a.tables, b.tables) &&
    sameFields(a.pipelines, b.pipelines) &&
    sameFields(a.checks, b.checks) &&
    sameFields(a.flags, b.flags)
  );
}

const GENERATED_SAMPLE = 200;

function buildDefaultPipelineInputs(entries: readonly Entry[], generation: GenerationInstance): PipelineInputs {
  return {
    dictionary: {
      name: "Dictionary",
      get: () => entries.map((e) => ({ key: e.hash, text: e.lemma, entry: e })),
    },
    ...(!generation.empty && {
      generated: {
        name: "Generated",
        get: () =>
          generatedSample(generation, GENERATED_SAMPLE).map((w) => ({
            key: w,
            text: w,
            entry: { lemma: w, part: "" },
          })),
      },
    }),
  };
}

function Status({ modified, errors }: { modified: boolean; errors: number }) {
  if (!modified && errors === 0) return null;
  return <span className="pipelines-status">
    {errors > 0 && <Tag intent="danger" round minimal title={plural(errors, "error")}>
      {errors}
    </Tag>}
    {modified && <Icon icon="dot" intent="warning" title="Unsaved changes" />}
  </span>;
}

const PREVIEW_DELAY = 300;

/** The Try panel's part select while the flags bar doesn't match the chosen part's flags. */
const CUSTOM_FLAGS = "\0custom";

function useSettled<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timeout = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timeout);
  }, [value, delay]);
  return settled;
}

function Content({ saved }: { saved: Config }) {
  const path = useParams()["*"] ?? "";
  const navigate = useNavigate();
  // The router commits a navigation in a later render than the draft change that goes with it, such as a rename, so a
  // move shows its view at once, and the view follows the URL whenever the URL changes.
  const [shown, setShown] = useState(() => ({ path, view: pathView(path) }));
  if (shown.path !== path) setShown({ path, view: pathView(path) });
  const view = shown.view;
  const setView = useCallback(
    (v: View) => {
      setShown({ path, view: v });
      navigate(viewPath(v), { replace: true, preventScrollReset: true });
    },
    [navigate, path],
  );
  const [draft, setDraft] = useState(saved);
  const [base, setBase] = useState(saved);
  const [savedElsewhere, setSavedElsewhere] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [confirmForget, setConfirmForget] = useState(false);
  const [tryInput, setTryInput] = useState("");
  const [flags, setFlags] = useState<Flags>({});
  const [tryPart, setTryPart] = useState("");
  const id = useId();
  /** The chosen Results input, or `null` for the default: generated words for `generate`, else the dictionary. */
  const [pageInput, setPageInput] = useState<string | null>(null);
  const [chosenCallers, setChosenCallers] = useState<Named<string | null>>({});
  const [resultsOnly, setResultsOnly] = useState(false);
  const [saving, runSave] = useAction();
  const { refresh, entries, config } = useData();
  const { api, entryPoints: declared, usePipelineInputs } = useSite();
  const sitePipelineInputs = usePipelineInputs();

  if (base !== saved) {
    setBase(saved);
    if (!sameConfig(base, saved)) {
      const untouched = sameConfig(draft, base);
      if (untouched) {
        setDraft(saved);
        setGeneration((g) => g + 1);
      }
      setSavedElsewhere(!untouched && !sameConfig(draft, saved));
    }
  }

  const dirty = !sameConfig(draft, saved);
  const { setDirty, dialog } = useDiscardGuard("/pipelines");
  useEffect(() => setDirty(dirty ? "the pipelines" : null), [dirty, setDirty]);

  const set = useMemo(() => new PipelineSet(draft), [draft]);
  const savedSet = useMemo(() => new PipelineSet(saved), [saved]);
  const [lastGood, setLastGood] = useState({ draft, set });
  if (lastGood.set !== set && set.errors.length === 0) setLastGood({ draft, set });
  const preview = useDeferredValue(useSettled(lastGood, PREVIEW_DELAY));
  const previewSet = preview.set;
  const errorsFor = (name: string) => set.errors.filter((e) => e.pipeline === name);
  const groupErrors = set.errors.filter(
    (e) => e.pipeline === undefined && e.check === undefined && e.table === undefined && e.part === undefined,
  );
  const tableErrors = set.errors.filter((e) => e.table !== undefined);
  const checkErrors = set.errors.filter((e) => e.check !== undefined);
  const flagErrors = set.errors.filter((e) => e.part !== undefined);
  const names = Object.keys(draft.pipelines);
  const current = typeof view === "object" && view.pipeline in draft.pipelines ? view.pipeline : null;
  const section = typeof view === "string" ? view : current === null ? "groups" : null;
  const currentErrors = useMemo(
    () => (current === null ? [] : set.errors.filter((e) => e.pipeline === current)),
    [set, current],
  );
  const pipelineCheck = nameCheck(PIPELINE_NAME, "letters, digits and _", names);
  const points = useMemo(() => entryPoints(previewSet, declared), [previewSet, declared]);
  const callers = useMemo((): readonly (string | null)[] => {
    if (current === null) return [];
    const direct = points.some((p) => p.name === current) ? [null] : [];
    return [...direct, ...points.filter((p) => p.name !== current && p.reach.has(current)).map((p) => p.name)];
  }, [points, current]);
  const chosen = current === null ? undefined : chosenCallers[current];
  const caller = chosen !== undefined && callers.includes(chosen) ? chosen : (callers[0] ?? null);

  const pipelineInputs = useMemo(
    () => ({
      ...sitePipelineInputs,
      ...buildDefaultPipelineInputs(entries, config.generation),
    }),
    [entries, config.generation, sitePipelineInputs],
  );
  const shownInput =
    pageInput ??
    ((current === "generate" || caller === "generate") && "generated" in pipelineInputs ? "generated" : "dictionary");
  const rowInputs = useMemo(() => pipelineInputs[shownInput].get(), [shownInput, pipelineInputs]);
  const runnable = current !== null && previewSet.errors.length === 0 && previewSet.has(current);
  const blocked =
    current !== null && !runnable && set.errors.length > 0
      ? `Fix ${plural(set.errors.length, "error")} to try the pipeline.`
      : null;

  const flagsPart = sameFields(tryPart === "" ? {} : previewSet.partFlags(tryPart), flags) ? tryPart : CUSTOM_FLAGS;

  const selectPipeline = useCallback(
    (name: string) => previewSet.has(name) && setView({ pipeline: name }),
    [previewSet, setView],
  );
  const setCaller = useCallback(
    (value: string) =>
      current !== null && setChosenCallers((all) => ({ ...all, [current]: value === "" ? null : value })),
    [current],
  );

  const comparison = ((): { savedSet: PipelineSet | null; note: string | null } => {
    if (current === null || sameConfig(saved, preview.draft)) return { savedSet: null, note: null };
    const missing = [current, ...(caller === null ? [] : [caller])].find((n) => !savedSet.has(n));
    if (missing !== undefined) {
      return { savedSet: null, note: `Not comparing with the saved pipelines, which have no ${missing}.` };
    }
    if (savedSet.errors.length > 0) {
      return { savedSet: null, note: "Not comparing with the saved pipelines, which have errors." };
    }
    return { savedSet, note: null };
  })();

  const isModified = (name: string) => saved.pipelines[name] !== draft.pipelines[name];

  const createPipeline = (name: string) => {
    setDraft((d) => ({ ...d, pipelines: { ...d.pipelines, [name]: "" } }));
    setView({ pipeline: name });
  };

  const renamePipeline = (from: string, to: string) => {
    setDraft((d) => ({ ...d, pipelines: renameKey(d.pipelines, from, to) }));
    setChosenCallers((s) => renameKey(s, from, to));
    setView({ pipeline: to });
  };

  const deletePipeline = (name: string) => {
    setDraft((d) => ({ ...d, pipelines: withoutKey(d.pipelines, name) }));
    setView("groups");
  };

  const forget = () => {
    setConfirmForget(false);
    setSavedElsewhere(false);
    setDraft(saved);
    setGeneration((g) => g + 1);
    if (current !== null && !(current in saved.pipelines)) setView("groups");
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
        {dirty && savedElsewhere && <Callout intent="warning" icon="warning-sign" className="pipelines-saved-elsewhere">
          Conflict between edits. Config has been modified since editing started.
        </Callout>}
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
            active={section === "groups"}
            endIcon={<Status modified={!sameFields(draft.groups, saved.groups)} errors={groupErrors.length} />}
            onClick={() => setView("groups")}
          />
          <Button
            alignText="start"
            fill
            icon="th"
            text="Tables"
            active={section === "tables"}
            endIcon={<Status modified={!sameFields(draft.tables, saved.tables)} errors={tableErrors.length} />}
            onClick={() => setView("tables")}
          />
          <Button
            alignText="start"
            fill
            icon="tick-circle"
            text="Checks"
            active={section === "checks"}
            endIcon={<Status modified={!sameFields(draft.checks, saved.checks)} errors={checkErrors.length} />}
            onClick={() => setView("checks")}
          />
          <Button
            alignText="start"
            fill
            icon="flag"
            text="Flags"
            active={section === "flags"}
            endIcon={<Status modified={!sameFields(draft.flags, saved.flags)} errors={flagErrors.length} />}
            onClick={() => setView("flags")}
          />
          <div className={`pipelines-nav-heading ${Classes.TEXT_MUTED}`}>Pipelines</div>
          {names.map((name) => <Button
            key={name}
            alignText="start"
            fill
            icon="flow-linear"
            text={name}
            active={current === name}
            endIcon={<Status modified={isModified(name)} errors={errorsFor(name).length} />}
            onClick={() => setView({ pipeline: name })}
          />)}
          {names.length === 0 && <p className={Classes.TEXT_MUTED}>No pipelines yet.</p>}
        </div>
        <NewName check={pipelineCheck} placeholder="New pipeline" onCreate={createPipeline} />
      </aside>
      <div className="pipelines-main">
        {typeof view === "object" && current === null && <Callout
          intent="warning"
          compact
          className="pipelines-unknown"
        >
          <Code>{path}</Code> not found!{" "}
          <Button size="small" variant="minimal" text="Dismiss" onClick={() => setView("groups")} />
        </Callout>}
        {section === "checks" ? (
          <div className="pipeline-workspace">
            <ChecksEditor
              checks={draft.checks}
              errors={checkErrors}
              pipelines={names}
              generation={generation}
              setChecks={(checks) => setDraft((d) => ({ ...d, checks }))}
            />
            <ChecksPanel draft={draft} set={set} />
          </div>
        ) : section === "flags" ? (
          <FlagsEditor
            flags={draft.flags}
            errors={flagErrors}
            readers={set.flagReaders()}
            setFlags={(flags) => setDraft((d) => ({ ...d, flags }))}
          />
        ) : section === "tables" ? (
          <TablesEditor
            tables={draft.tables}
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
              errors={currentErrors}
              check={pipelineCheck}
              setSource={(source) => setDraft((d) => ({ ...d, pipelines: { ...d.pipelines, [current]: source } }))}
              onRename={(to) => renamePipeline(current, to)}
              onDelete={() => deletePipeline(current)}
              onCall={(name) => set.has(name) && setView({ pipeline: name })}
            />
            <div className={`pipeline-output${preview === lastGood ? "" : " pipeline-output-pending"}`}>
              <div className="pipeline-output-header">
                <FormGroup inline label="Input" labelFor={`${id}-input`} className="pipeline-page-input">
                  <HTMLSelect
                    id={`${id}-input`}
                    value={shownInput}
                    onChange={(e) => setPageInput(e.currentTarget.value)}
                  >
                    {Object.entries(pipelineInputs).map(([value, { name }]) => <option key={value} value={value}>
                      {name}
                    </option>)}
                  </HTMLSelect>
                </FormGroup>
                <FormGroup inline label="Flags of" labelFor={`${id}-flags`} className="pipeline-page-input">
                  <HTMLSelect
                    id={`${id}-flags`}
                    value={flagsPart}
                    onChange={(e) => {
                      const part = e.currentTarget.value;
                      setTryPart(part);
                      setFlags(part === "" ? {} : previewSet.partFlags(part));
                    }}
                  >
                    {flagsPart === CUSTOM_FLAGS && <option value={CUSTOM_FLAGS} disabled>
                      Custom
                    </option>}
                    <option value="">No part</option>
                    {Object.keys(config.parts).map((part) => <option key={part} value={part}>
                      {config.parts[part]}
                    </option>)}
                  </HTMLSelect>
                </FormGroup>
                <FlagsBar
                  flags={flags}
                  flagNames={previewSet.flags(caller ?? current)}
                  setFlag={(name, on) => setFlags((f) => (on ? { ...f, [name]: true } : withoutKey(f, name)))}
                />
              </div>
              {runnable && lastGood.set !== set && <Callout
                intent="warning"
                icon="history"
                className="pipeline-output-outdated"
              >
                Showing the last version without errors.
              </Callout>}
              <TryPanel
                set={previewSet}
                savedSet={comparison.savedSet}
                name={current}
                runnable={runnable}
                blocked={blocked}
                input={tryInput}
                setInput={setTryInput}
                flags={flags}
                onCall={selectPipeline}
              />
              <Divider className="pipeline-output-divider" />
              {runnable && <ResultsTable
                inputs={rowInputs}
                set={previewSet}
                savedSet={comparison.savedSet}
                name={current}
                caller={caller}
                callers={callers}
                setCaller={setCaller}
                note={comparison.note}
                resultsOnly={resultsOnly}
                setResultsOnly={setResultsOnly}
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
    {dialog}
  </PendingFieldset>;
}

export default function PipelinesPage() {
  const { config } = useData();
  const saved = useMemo((): Config => {
    const { groups, tables, pipelines, checks, flags } = configOrEmpty(config.config.pipelines, DEFAULT_PIPELINES);
    return { groups, tables: tables ?? {}, pipelines, checks: checks ?? {}, flags: flags ?? {} };
  }, [config.config.pipelines]);

  return <div className="page-content">
    <Content saved={saved} />
  </div>;
}
