import { Alert, Button, Callout, Code } from "@blueprintjs/core";
import {
  createContext,
  KeyboardEvent,
  PropsWithChildren,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { BlockerFunction, Link, useBlocker, useNavigate } from "react-router-dom";

import { ApiBase } from "../apiTypes";
import { uri } from "../util";
import PendingFieldset from "./PendingFieldset";

// TODO: Temporary
export const EDIT_BASE = "edit-next";

export interface EditSession {
  /** The open block: "word", "add", "arrange" or a hash. */
  readonly open: string | undefined;
  readonly openBlock: (block: string, search?: Readonly<Record<string, string>>) => void;
  /** Closes the open block, asking first if it has unsaved changes. */
  readonly close: () => void;
  /** Closes the open block without asking, after saving or deleting, or goes to `to`. */
  readonly finish: (to?: string) => void;
  /** What the open block calls itself when it has unsaved changes, or `null` if no unsaved changes. */
  readonly setDirty: (label: string | null) => void;
}

const EditSessionContext = createContext<EditSession | null>(null);

export function useEditSession(): EditSession {
  const session = useContext(EditSessionContext);
  if (session === null) {
    throw new Error("No edit session provided");
  }
  return session;
}

export function EditSessionProvider({ hash, open, children }: PropsWithChildren<{ hash: string; open?: string }>) {
  const navigate = useNavigate();
  // The ref is what the blocker reads, so a save can clear it right before navigating. The state is for the dialog.
  const dirty = useRef<string | null>(null);
  const [label, setLabel] = useState("");
  const base = uri`/${EDIT_BASE}/${hash}`;

  const setDirty = useCallback((l: string | null) => {
    dirty.current = l;
    if (l !== null) setLabel(l);
  }, []);

  const shouldBlock = useCallback<BlockerFunction>(
    ({ currentLocation: from, nextLocation: to }) =>
      dirty.current !== null && (from.pathname !== to.pathname || from.search !== to.search),
    [],
  );
  const blocker = useBlocker(shouldBlock);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current !== null) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  const session = useMemo<EditSession>(() => {
    const go = (pathname: string, search = "") =>
      navigate({ pathname, search }, { replace: true, preventScrollReset: true });
    return {
      open,
      openBlock: (block, search) =>
        go(base + uri`/${block}`, search ? `?${new URLSearchParams(search)}` : ""),
      close: () => go(base),
      finish: (to) => {
        dirty.current = null;
        if (to === undefined) {
          go(base);
        } else {
          navigate(to, { replace: true });
        }
      },
      setDirty,
    };
  }, [base, navigate, open, setDirty]);

  return <EditSessionContext value={session}>
    {children}
    <Alert
      isOpen={blocker.state === "blocked"}
      intent="danger"
      icon="trash"
      confirmButtonText="Discard"
      cancelButtonText="Keep editing"
      canEscapeKeyCancel
      onConfirm={() => {
        dirty.current = null;
        blocker.proceed?.();
      }}
      onCancel={() => blocker.reset?.()}
    >
      <p>Discard your changes to {label}?</p>
    </Alert>
  </EditSessionContext>;
}

/**
 * An open block's frame. It scrolls into view when it opens, because the browser's scroll anchoring can push it out
 * of view when a block above it grows or shrinks.
 */
export function OpenBlock({ id, children }: PropsWithChildren<{ id: string }>) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return <div className="edit-block edit-block-open" id={`block-${id}`} ref={ref}>
    {children}
  </div>;
}

/** One block of the page: its read view with an edit button, or its form while it's open. */
export function EditBlock({ id, view, children }: PropsWithChildren<{ id: string; view: ReactNode }>) {
  const { open, openBlock } = useEditSession();
  if (open === id) {
    return <OpenBlock id={id}>{children}</OpenBlock>;
  }
  return <div className="edit-block" id={`block-${id}`}>
    <Button
      className="edit-block-button"
      icon="edit"
      variant="minimal"
      intent="primary"
      title="Edit"
      aria-label="Edit"
      onClick={() => openBlock(id)}
    />
    <div className="edit-block-view">{view}</div>
  </div>;
}

function formatTime(time: string): string {
  const date = new Date(time);
  return isNaN(date.getTime()) ? time : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" });
}

export function Time({ time }: { time: string }) {
  return <span title={time}>{formatTime(time)}</span>;
}

export function RecordInfo({ record }: { record: ApiBase }) {
  return <span className="edit-record-info">
    <Code>{record.hash}</Code> · created <Time time={record.created_at} /> · updated <Time time={record.updated_at} />
  </span>;
}

interface BlockFormProps {
  /** How the discard question names the block, such as "meaning 2". */
  label: string;
  dirty: boolean;
  record?: ApiBase;
  onSave?: () => void;
  canSave?: boolean;
  saving?: boolean;
  onDelete?: () => void;
  deleteText?: string;
  pending?: boolean;
}

export function BlockForm({
  label,
  dirty,
  record,
  onSave,
  canSave = true,
  saving = false,
  onDelete,
  deleteText = "Delete",
  pending = false,
  children,
}: PropsWithChildren<BlockFormProps>) {
  const { setDirty, close } = useEditSession();
  const save = onSave !== undefined && dirty && canSave ? onSave : undefined;

  useEffect(() => {
    setDirty(dirty ? label : null);
    return () => setDirty(null);
  }, [dirty, label, setDirty]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Events from portals, such as a dialog opened by this form, bubble here too.
    if (!e.currentTarget.contains(e.target as Node)) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && save !== undefined) {
      e.preventDefault();
      save();
    }
  };

  return <div className="edit-form" onKeyDown={onKeyDown}>
    <PendingFieldset pending={saving || pending}>
      {children}
      <div className="edit-form-footer">
        <div className="edit-form-buttons">
          {onSave !== undefined && <Button
            intent="primary"
            text="Save"
            onClick={save}
            disabled={save === undefined}
            loading={saving}
          />}
          <Button text="Cancel" onClick={close} />
          {onDelete !== undefined && <Button
            intent="danger"
            icon="trash"
            text={deleteText}
            onClick={onDelete}
          />}
        </div>
        {record !== undefined && <RecordInfo record={record} />}
      </div>
    </PendingFieldset>
  </div>;
}

export function PlaceholderForm({ record, old }: { record?: ApiBase; old?: string }) {
  return <BlockForm label="placeholder" dirty={false} record={record}>
    <Callout intent="danger" compact>
      Not implemented. {old !== undefined && <Link to={old}>Use the old editor.</Link>}
    </Callout>
  </BlockForm>;
}

export function ConfirmDelete({
  isOpen,
  loading,
  onConfirm,
  onCancel,
  children,
}: PropsWithChildren<{ isOpen: boolean; loading: boolean; onConfirm: () => void; onCancel: () => void }>) {
  return <Alert
    isOpen={isOpen}
    intent="danger"
    icon="trash"
    confirmButtonText="Delete"
    cancelButtonText="Cancel"
    canEscapeKeyCancel
    loading={loading}
    onConfirm={onConfirm}
    onCancel={onCancel}
  >
    {children}
  </Alert>;
}
