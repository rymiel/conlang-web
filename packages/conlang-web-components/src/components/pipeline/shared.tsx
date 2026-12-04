import { Button, Callout, Classes, ControlGroup, FormGroup, InputGroup } from "@blueprintjs/core";
import { PropsWithChildren, useState } from "react";

import { PipelineError } from "../../lang/pipeline/config";
import { plural } from "../../util";

export type Named<T> = { readonly [name: string]: T };

export type NameCheck = (name: string) => string | null;

export const PAGE_ROWS = 200;

export function renameKey<T>(record: Named<T>, from: string, to: string): Named<T> {
  return Object.fromEntries(Object.entries(record).map(([k, v]) => [k === from ? to : k, v]));
}

export function withoutKey<T>(record: Named<T>, key: string): Named<T> {
  const { [key]: _, ...rest } = record;
  return rest;
}

export function nameCheck(pattern: RegExp, allowed: string, existing: readonly string[]): NameCheck {
  return (name) => {
    if (name === "") return "Enter a name.";
    if (!pattern.test(name)) return `Use only ${allowed}.`;
    if (existing.includes(name)) return "That name is already used.";
    return null;
  };
}

interface NameInputProps {
  name: string;
  check: NameCheck;
  onRename: (name: string) => void;
  small?: boolean;
}
export function NameInput({ name, check, onRename, small }: NameInputProps) {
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
export function NewName({ check, placeholder, onCreate, children }: PropsWithChildren<NewNameProps>) {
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

export function ErrorList({ errors }: { errors: readonly PipelineError[] }) {
  return <Callout intent="danger" icon="error" title={plural(errors.length, "error")} className="pipeline-errors">
    <ul>
      {errors.map((e, i) => <li key={i}>
        {e.line !== undefined && <b>Line {e.line}: </b>}
        {e.message}
      </li>)}
    </ul>
  </Callout>;
}

interface MoreRowsProps {
  limit: number;
  total: number;
  unit: string;
  onMore: () => void;
}
/** How many of the rows show, and a button for the next page of them, while some are hidden. */
export function MoreRows({ limit, total, unit, onMore }: MoreRowsProps) {
  if (total <= limit) return null;
  return <div className="pipeline-more">
    <span className={Classes.TEXT_MUTED}>
      Showing {limit} of {plural(total, unit)}.
    </span>
    <Button
      text={`Show ${Math.min(PAGE_ROWS, total - limit)} more`}
      variant="minimal"
      intent="primary"
      onClick={onMore}
    />
  </div>;
}
