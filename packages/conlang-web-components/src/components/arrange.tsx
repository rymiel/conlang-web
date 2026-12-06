import { Button, H4, Icon } from "@blueprintjs/core";
import { ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { ApiSection } from "../apiTypes";
import { useData, useSite } from "../site/context";
import {
  canMoveSection,
  Direction,
  layoutOf,
  moveMeaning,
  moveSection,
  SummaryWord,
  textSummary,
} from "../site/layout";
import { allSections, sectionKind, SectionTitle } from "../site/sections";
import { Entry } from "../site/types";
import { sameFields, uri } from "../util";
import { BlockForm, useSaveBlock } from "./editSession";
import { coalesceInterlinearData, parseInterlinear } from "./interlinear";

type Row =
  | { readonly kind: "meaning"; readonly hash: string; readonly index: number }
  | { readonly kind: "section"; readonly hash: string }
  | { readonly kind: "divider"; readonly hash: "word" };

export function Arrows({
  name,
  up,
  down,
  onMove,
}: {
  name: string;
  up: boolean;
  down: boolean;
  onMove: (dir: Direction) => void;
}) {
  return <span className="arrange-arrows">
    <Button
      size="small"
      variant="minimal"
      icon="arrow-up"
      data-dir={-1}
      disabled={!up}
      title="Move up"
      aria-label={`Move ${name} up`}
      onClick={() => onMove(-1)}
    />
    <Button
      size="small"
      variant="minimal"
      icon="arrow-down"
      data-dir={1}
      disabled={!down}
      title="Move down"
      aria-label={`Move ${name} down`}
      onClick={() => onMove(1)}
    />
  </span>;
}

function summary(section: ApiSection, word: (hash: string) => SummaryWord | undefined): string {
  if (section.title === SectionTitle.TRANSLATION) {
    const { srcText, engText } = coalesceInterlinearData(parseInterlinear(section.content));
    return `${srcText} ${engText}`;
  }
  return textSummary(section.content, word);
}

export function ArrangeForm({ entry }: { entry: Entry }) {
  const { api } = useSite();
  const { entries } = useData();
  const initial = layoutOf(entry);
  const [layout, setLayout] = useState(initial);
  const [moved, setMoved] = useState<{ hash: string; dir: Direction } | null>(null);
  const [saving, runSave] = useSaveBlock();
  const list = useRef<HTMLUListElement>(null);

  const meanings = useMemo(() => new Map(entry.meanings.map((m) => [m.hash, m])), [entry]);
  const sections = useMemo(() => new Map(allSections(entry).map((s) => [s.hash, s])), [entry]);
  const byHash = useMemo(() => new Map(entries.map((e) => [e.hash, e])), [entries]);

  const rows: Row[] = [
    ...layout.meanings.flatMap((m, index): Row[] => [
      { kind: "meaning", hash: m.hash, index },
      ...m.sections.map((hash): Row => ({ kind: "section", hash })),
    ]),
    { kind: "divider", hash: "word" },
    ...layout.sections.map((hash): Row => ({ kind: "section", hash })),
  ];

  useEffect(() => {
    if (moved === null) return;
    const row = list.current?.querySelector<HTMLElement>(`[data-hash="${moved.hash}"]`);
    row?.scrollIntoView({ block: "nearest" });
    const button =
      row?.querySelector<HTMLButtonElement>(`button[data-dir="${moved.dir}"]:not(:disabled)`) ??
      row?.querySelector<HTMLButtonElement>("button:not(:disabled)");
    button?.focus();
  }, [layout, moved]);

  const move = (kind: "meaning" | "section", hash: string, dir: Direction) => {
    setLayout((l) => (kind === "meaning" ? moveMeaning(l, hash, dir) : moveSection(l, hash, dir)));
    setMoved({ hash, dir });
  };

  const save = () => runSave(() => api.lang(uri`/word/${entry.hash}/layout`, "POST", {}, layout));

  const renderRow = (row: Row): ReactNode => {
    const className = `arrange-row arrange-row-${row.kind}${moved?.hash === row.hash ? " arrange-row-moved" : ""}`;
    if (row.kind === "divider") {
      return <li key={row.hash} className={className}>
        Word sections
      </li>;
    } else if (row.kind === "meaning") {
      const meaning = meanings.get(row.hash);
      if (meaning === undefined) return null;
      return <li key={row.hash} className={className} data-hash={row.hash}>
        <span className="arrange-text">
          {row.index + 1}. {meaning.prefix && <i>({meaning.prefix}) </i>}
          {meaning.eng}
        </span>
        <Arrows
          name={`meaning ${row.index + 1}`}
          up={row.index > 0}
          down={row.index < layout.meanings.length - 1}
          onMove={(dir) => move("meaning", row.hash, dir)}
        />
      </li>;
    } else {
      const section: ApiSection | undefined = sections.get(row.hash);
      if (section === undefined) return null;
      const kind = sectionKind(section.title);
      const name = kind?.name ?? section.title;
      return <li key={row.hash} className={className} data-hash={row.hash}>
        <Icon className="arrange-icon" icon={kind?.icon ?? "document"} />
        <span className="arrange-text">
          <span className="arrange-kind">{name}</span>
          {summary(section, (hash) => byHash.get(hash))}
        </span>
        <Arrows
          name={name.toLowerCase()}
          up={canMoveSection(layout, row.hash, -1)}
          down={canMoveSection(layout, row.hash, 1)}
          onMove={(dir) => move("section", row.hash, dir)}
        />
      </li>;
    }
  };

  return <BlockForm label="the order" dirty={!sameFields(layout, initial)} record={entry} onSave={save} saving={saving}>
    <H4>Arrange</H4>
    <ul className="arrange-outline" ref={list}>
      {rows.map(renderRow)}
    </ul>
  </BlockForm>;
}
