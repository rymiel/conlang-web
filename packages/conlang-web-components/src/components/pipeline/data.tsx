import { Button, Card, Classes, H3, HTMLSelect, HTMLTable, InputGroup, Tag, TextArea } from "@blueprintjs/core";
import { useState } from "react";

import {
  EMPTY,
  GROUP_NAME,
  PipelineError,
  PipelineGroup,
  PipelinesConfig,
  PipelineTable,
} from "../../lang/pipeline/config";
import { plural } from "../../util";
import { ErrorList, NameCheck, nameCheck, NameInput, NewName, renameKey, withoutKey } from "./shared";

type Groups = PipelinesConfig["groups"];
type Tables = NonNullable<PipelinesConfig["tables"]>;

function listToText(items: readonly string[]): string {
  return items.map((i) => (i === "" ? EMPTY : i)).join(" ");
}

function textToList(text: string): readonly string[] {
  return text
    .split(/\s+/)
    .filter((i) => i !== "")
    .map((i) => (i === EMPTY ? "" : i));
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
    <div className={Classes.TEXT_MUTED}>{plural(items.length, "item")}</div>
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
export function GroupsEditor({ groups, errors, setGroups, generation }: GroupsEditorProps) {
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
                placeholder={EMPTY}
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
export function TablesEditor({ tables, errors, setTables, generation }: TablesEditorProps) {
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
