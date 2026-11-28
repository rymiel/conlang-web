import { Button, H4, Icon } from "@blueprintjs/core";
import { ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { useAction } from "../site/action";
import { useData, useSite } from "../site/context";
import { canMoveSection, Direction, layoutOf, moveMeaning, moveSection, textSummary } from "../site/layout";
import { SectionTitle } from "../site/sections";
import { FullEntry, FullSection } from "../site/types";
import { sameFields, uri } from "../util";
import { BlockForm, useEditSession } from "./editSession";
import { coalesceInterlinearData, parseInterlinear } from "./interlinear";
import { sectionIcon, sectionName } from "./sectionForms";

type Row =
  | { readonly kind: "meaning"; readonly hash: string; readonly index: number; readonly count: number }
  | { readonly kind: "section"; readonly hash: string }
  | { readonly kind: "divider"; readonly hash: "word" };

function Arrows({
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

function summary(section: FullSection, word: (hash: string) => string | undefined): string {
  if (section.title === SectionTitle.TRANSLATION) {
    const { srcText, engText } = coalesceInterlinearData(parseInterlinear(section.content));
    return `${srcText} ${engText}`;
  }
  return textSummary(section.content, word);
}

export function ArrangeForm({ entry }: { entry: FullEntry }) {
  const { api } = useSite();
  const { refresh, entries } = useData();
  const session = useEditSession();
  const initial = layoutOf(entry);
  const [layout, setLayout] = useState(initial);
  const [moved, setMoved] = useState<{ hash: string; dir: Direction } | null>(null);
  const [saving, runSave] = useAction();
  const list = useRef<HTMLUListElement>(null);

  const meanings = useMemo(() => new Map(entry.meanings.map((m) => [m.hash, m])), [entry]);
  const sections = useMemo(
    () => new Map([...entry.sections, ...entry.meanings.flatMap((m) => m.sections)].map((s) => [s.hash, s])),
    [entry],
  );
  const disp = useMemo(() => new Map(entries.map((e) => [e.hash, e.disp])), [entries]);

  const rows: Row[] = [
    ...layout.meanings.flatMap((m, index): Row[] => [
      { kind: "meaning", hash: m.hash, index, count: layout.meanings.length },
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

  const save = () =>
    runSave(async () => {
      await api.lang(uri`/word/${entry.hash}/layout`, "POST", {}, layout);
      await refresh();
      session.finish();
    });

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
          down={row.index < row.count - 1}
          onMove={(dir) => move("meaning", row.hash, dir)}
        />
      </li>;
    } else {
      const section: FullSection | undefined = sections.get(row.hash);
      if (section === undefined) return null;
      const name = sectionName(section.title);
      return <li key={row.hash} className={className} data-hash={row.hash}>
        <Icon className="arrange-icon" icon={sectionIcon(section.title) ?? "document"} />
        <span className="arrange-text">
          <span className="arrange-kind">{name}</span>
          {summary(section, (hash) => disp.get(hash))}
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
