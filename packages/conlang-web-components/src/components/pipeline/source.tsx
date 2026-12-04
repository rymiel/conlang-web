import { Alert, Button, Code } from "@blueprintjs/core";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { Annotation, EditorState, RangeSet, StateEffect, StateField, Text } from "@codemirror/state";
import {
  Decoration,
  DecorationSet,
  EditorView,
  GutterMarker,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumberMarkers,
  lineNumbers,
  WidgetType,
} from "@codemirror/view";
import { ReactNode, useEffect, useRef, useState } from "react";

import { PipelineError } from "../../lang/pipeline/config";
import { Token, tokenizeLine, TokenType } from "../../lang/pipeline/tokens";
import { ErrorList, NameCheck, NameInput } from "./shared";

type LineErrors = ReadonlyMap<number, readonly string[]>;

const marks = new Map<TokenType, Decoration>();
function mark(type: TokenType, text: string): Decoration {
  if (type === "pipeline") {
    return Decoration.mark({
      class: "pipeline-tok-pipeline",
      attributes: { "data-pipeline": text, title: "Ctrl-click to open" },
    });
  }
  let found = marks.get(type);
  if (found === undefined) {
    found = Decoration.mark({ class: `pipeline-tok-${type}` });
    marks.set(type, found);
  }
  return found;
}

function highlight(doc: Text): DecorationSet {
  const ranges = [];
  for (let n = 1; n <= doc.lines; n++) {
    const line = doc.line(n);
    for (const t of tokenizeLine(line.text)) {
      ranges.push(mark(t.type, line.text.slice(t.from, t.to)).range(line.from + t.from, line.from + t.to));
    }
  }
  return Decoration.set(ranges, true);
}

const highlighting = StateField.define<DecorationSet>({
  create: (state) => highlight(state.doc),
  update: (value, tr) => (tr.docChanged ? highlight(tr.state.doc) : value),
  provide: (f) => EditorView.decorations.from(f),
});

class ErrorMessage extends WidgetType {
  constructor(readonly messages: readonly string[]) {
    super();
  }

  eq(other: ErrorMessage) {
    return other.messages.join("\n") === this.messages.join("\n");
  }

  toDOM() {
    const span = document.createElement("span");
    span.className = "pipeline-source-error";
    span.textContent = this.messages.join(" · ");
    return span;
  }
}

const errorLine = Decoration.line({ class: "pipeline-source-failed" });
const errorGutter = new (class extends GutterMarker {
  elementClass = "pipeline-source-failed";
})();

interface ErrorState {
  readonly lines: LineErrors;
  readonly decorations: DecorationSet;
  readonly markers: RangeSet<GutterMarker>;
}

function errorState(lines: LineErrors, doc: Text): ErrorState {
  const decorations = [];
  const markers = [];
  for (const [n, messages] of [...lines].sort(([a], [b]) => a - b)) {
    if (n < 1 || n > doc.lines) continue;
    const line = doc.line(n);
    decorations.push(errorLine.range(line.from));
    decorations.push(Decoration.widget({ widget: new ErrorMessage(messages), side: 1 }).range(line.to));
    markers.push(errorGutter.range(line.from));
  }
  return { lines, decorations: Decoration.set(decorations, true), markers: RangeSet.of(markers) };
}

function sameErrors(a: LineErrors, b: LineErrors): boolean {
  return a.size === b.size && [...a].every(([n, m]) => b.get(n)?.join("\n") === m.join("\n"));
}

const setErrors = StateEffect.define<LineErrors>();

const errors = StateField.define<ErrorState>({
  create: (state) => errorState(new Map(), state.doc),
  update: (value, tr) => {
    let lines = value.lines;
    for (const e of tr.effects) if (e.is(setErrors) && !sameErrors(e.value, lines)) lines = e.value;
    return lines === value.lines && !tr.docChanged ? value : errorState(lines, tr.state.doc);
  },
  provide: (f) => [EditorView.decorations.from(f, (s) => s.decorations), lineNumberMarkers.from(f, (s) => s.markers)],
});

function lineErrors(list: readonly PipelineError[]): LineErrors {
  const lines = new Map<number, string[]>();
  for (const e of list) {
    if (e.line === undefined) continue;
    lines.set(e.line, [...(lines.get(e.line) ?? []), e.message]);
  }
  return lines;
}

const external = Annotation.define<boolean>();

interface PipelineSourceProps {
  value: string;
  errors: readonly PipelineError[];
  onChange: (value: string) => void;
  onCall: (name: string) => void;
}
function PipelineSource({ value, errors: list, onChange, onCall }: PipelineSourceProps) {
  const parent = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const callbacks = useRef({ onChange, onCall });
  const [initial] = useState(value);

  useEffect(() => {
    callbacks.current = { onChange, onCall };
  });

  useEffect(() => {
    const created = new EditorView({
      parent: parent.current!,
      state: EditorState.create({
        doc: initial,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightSpecialChars(),
          highlightActiveLine(),
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({ spellcheck: "false", autocapitalize: "off", autocorrect: "off" }),
          highlighting,
          errors,
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !update.transactions.some((tr) => tr.annotation(external))) {
              callbacks.current.onChange(update.state.doc.toString());
            }
          }),
          EditorView.domEventHandlers({
            mousedown: (e) => {
              if (!(e.ctrlKey || e.metaKey) || !(e.target instanceof Element)) return false;
              const name = e.target.closest<HTMLElement>("[data-pipeline]")?.dataset.pipeline;
              if (name === undefined) return false;
              e.preventDefault();
              callbacks.current.onCall(name);
              return true;
            },
          }),
        ],
      }),
    });
    if (initial === "") created.focus();
    view.current = created;
    return () => {
      created.destroy();
      view.current = null;
    };
  }, [initial]);

  useEffect(() => {
    const v = view.current;
    if (v === null || v.state.doc.toString() === value) return;
    v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value }, annotations: external.of(true) });
  }, [value]);

  useEffect(() => {
    view.current?.dispatch({ effects: setErrors.of(lineErrors(list)) });
  }, [list]);

  return <div className="pipeline-source pipeline-code" ref={parent} />;
}

function nest(text: string, tokens: readonly Token[], from: number, to: number, onCall: (name: string) => void) {
  const nodes: ReactNode[] = [];
  let pos = from;
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    let j = i + 1;
    while (j < tokens.length && tokens[j].from < token.to) j++;
    if (token.from > pos) nodes.push(text.slice(pos, token.from));
    const className = `pipeline-tok-${token.type}`;
    const content = nest(text, tokens.slice(i + 1, j), token.from, token.to, onCall);
    const name = text.slice(token.from, token.to);
    nodes.push(
      token.type === "pipeline" ? (
        <a key={token.from} className={className} onClick={() => onCall(name)}>
          {content}
        </a>
      ) : (
        <span key={token.from} className={className}>
          {content}
        </span>
      ),
    );
    pos = token.to;
    i = j;
  }
  if (pos < to) nodes.push(text.slice(pos, to));
  return nodes;
}

export function HighlightedLine({ line, onCall }: { line: string; onCall: (name: string) => void }) {
  const from = line.length - line.trimStart().length;
  return <span className="pipeline-highlighted">
    {nest(line, tokenizeLine(line), from, line.trimEnd().length, onCall)}
  </span>;
}

interface PipelineEditorProps {
  name: string;
  source: string;
  errors: readonly PipelineError[];
  check: NameCheck;
  setSource: (source: string) => void;
  onRename: (name: string) => void;
  onDelete: () => void;
  onCall: (name: string) => void;
}
export function PipelineEditor(props: PipelineEditorProps) {
  const { name, source, errors, check, setSource, onRename, onDelete, onCall } = props;
  const [confirming, setConfirming] = useState(false);
  const general = errors.filter((e) => e.line === undefined);

  return <div className="pipeline-editor">
    <div className="pipeline-editor-header">
      <NameInput key={name} name={name} check={check} onRename={onRename} />
      <Button icon="trash" intent="danger" text="Delete pipeline" onClick={() => setConfirming(true)} />
    </div>
    {general.length > 0 && <ErrorList errors={general} />}
    <PipelineSource value={source} errors={errors} onChange={setSource} onCall={onCall} />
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
