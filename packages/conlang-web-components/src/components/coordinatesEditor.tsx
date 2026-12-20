import { Button, Card, Switch } from "@blueprintjs/core";
import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";

import { useData } from "../site/context";
import { CoordinateConfig } from "../site/coordinates";
import { WordLink } from "../site/display";
import { Direction } from "../site/layout";
import { shortMeaning } from "../site/links";
import { Entry } from "../site/types";
import { Arrows } from "./arrange";
import { NameCheck, NameInput, NewName, renameKey, withoutKey } from "./pipeline/shared";
import { WordSelect } from "./wordSelect";

type SetConfig = CoordinateConfig[string];

function swap<T>(items: readonly T[], index: number, dir: Direction): T[] {
  const moved = [...items];
  [moved[index], moved[index + dir]] = [moved[index + dir], moved[index]];
  return moved;
}

function Member({ hash }: { hash: string }) {
  const { entries } = useData();
  const entry = entries.find((e) => e.hash === hash);
  if (entry === undefined) return <a className="missing-link">{hash}</a>;
  const meaning = entry.meanings[0];
  return <span>
    <WordLink entry={entry} />
    {meaning !== undefined && <span className="coordinate-meaning"> {shortMeaning(meaning.eng)}</span>}
  </span>;
}

function SetEditor({
  name,
  set,
  check,
  word,
  first,
  last,
  onChange,
  onRename,
  onMove,
  onRemove,
}: {
  name: string;
  set: SetConfig;
  check: NameCheck;
  /** The word from `?word=`, which can be added in one click. */
  word: Entry | undefined;
  first: boolean;
  last: boolean;
  onChange: (set: SetConfig) => void;
  onRename: (name: string) => void;
  onMove: (dir: Direction) => void;
  onRemove: () => void;
}) {
  const members = set.members ?? [];
  const add = (entry: Entry) => {
    if (!members.includes(entry.hash)) onChange({ ...set, members: [...members, entry.hash] });
  };
  const setGlosses = (glosses: boolean) => {
    const { glosses: _, ...rest } = set;
    onChange(glosses ? { ...rest, glosses: true } : rest);
  };
  const focused = word !== undefined && members.includes(word.hash);

  return <Card compact className={focused ? "coordinate-set hash-target" : "coordinate-set"}>
    <div className="coordinate-set-header">
      <NameInput name={name} check={check} onRename={onRename} small />
      <Switch label="Glosses" checked={set.glosses === true} onChange={(e) => setGlosses(e.currentTarget.checked)} />
      <Arrows name={name} up={!first} down={!last} onMove={onMove} />
      <Button
        size="small"
        variant="minimal"
        icon="trash"
        intent="danger"
        title="Delete set"
        aria-label={`Delete ${name}`}
        onClick={onRemove}
      />
    </div>
    <ol className="coordinate-members">
      {members.map((hash, i) => <li key={hash}>
        <span className="coordinate-index">{i + 1}.</span>
        <Member hash={hash} />
        <span className="coordinate-member-actions">
          <Arrows
            name={hash}
            up={i > 0}
            down={i < members.length - 1}
            onMove={(dir) => onChange({ ...set, members: swap(members, i, dir) })}
          />
          <Button
            size="small"
            variant="minimal"
            icon="cross"
            title="Remove"
            aria-label={`Remove ${hash}`}
            onClick={() => onChange({ ...set, members: members.filter((m) => m !== hash) })}
          />
        </span>
      </li>)}
    </ol>
    <div className="coordinate-set-footer">
      {word !== undefined && !members.includes(word.hash) && <Button
        size="small"
        icon="add"
        intent="success"
        onClick={() => add(word)}
      >
        <i>{word.lemma}</i>
      </Button>}
      <WordSelect onSelect={add}>
        <Button size="small" icon="add" text="Member" />
      </WordSelect>
    </div>
  </Card>;
}

export function CoordinatesEditor({
  data,
  setData,
}: {
  data: CoordinateConfig;
  setData: (data: CoordinateConfig) => void;
}) {
  const { entries } = useData();
  const [params] = useSearchParams();
  const hash = params.get("word");
  const word = entries.find((e) => e.hash === hash);
  const ref = useRef<HTMLDivElement>(null);
  const sets = Object.entries(data);
  const check: NameCheck = (name) => {
    if (name.trim() === "") return "Enter a name.";
    if (name in data) return "That name is already used.";
    return null;
  };

  useEffect(() => {
    ref.current?.querySelector(".hash-target")?.scrollIntoView();
  }, []);

  return <div className="coordinates-editor" ref={ref}>
    {sets.map(([name, set], i) => <SetEditor
      key={name}
      name={name}
      set={set}
      check={check}
      word={word}
      first={i === 0}
      last={i === sets.length - 1}
      onChange={(changed) => setData({ ...data, [name]: changed })}
      onRename={(to) => setData(renameKey(data, name, to))}
      onMove={(dir) => setData(Object.fromEntries(swap(sets, i, dir)))}
      onRemove={() => setData(withoutKey(data, name))}
    />)}
    <NewName
      check={check}
      placeholder="New set"
      onCreate={(name) => setData({ ...data, [name]: { members: word === undefined ? [] : [word.hash] } })}
    />
  </div>;
}
