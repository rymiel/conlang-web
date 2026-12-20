import { Button, Classes, Code, HTMLTable, Icon, InputGroup } from "@blueprintjs/core";
import { MouseEvent, useCallback, useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { useData, usePartTitle, useSite } from "../site/context";
import { StatusIcons } from "../site/display";
import { COORDINATE_KIND, SectionTitle, SIMPLE_SECTIONS } from "../site/sections";
import { Entry, Meaning } from "../site/types";
import { plural } from "../util";
import { AnchorButton } from "./button";
import { SearchHelp } from "./searchHelp";
import { Pronunciation } from "./transcription";
import UserOnly from "./UserOnly";

function Meanings({ meanings }: { meanings: readonly Meaning[] }) {
  let toBe = false;
  return meanings.map((m, mi) => {
    let eng = m.eng;
    if (eng.startsWith("to be ")) {
      if (toBe) {
        eng = eng.slice(6);
      } else {
        toBe = true;
      }
    }
    return (mi === 0 ? "" : "; ") + eng;
  });
}

interface Generated {
  /** Whether the word page generates an Etymology (`hasOrigin`). */
  origin: boolean;
  /** Whether the word is in a coordinate set. */
  inSet: boolean;
}

function EnglishCell({ entry, origin, inSet }: { entry: Entry } & Generated) {
  return <span>
    <span className="dictionary-icons dictionary-icons-before">
      <StatusIcons entry={entry} />
    </span>
    <Meanings meanings={entry.meanings} />
    <span className="dictionary-icons dictionary-icons-after">
      {entry.meanings.some((m) => m.sections.some((s) => s.title === SectionTitle.TRANSLATION)) && <Icon
        icon="label"
        title="has a translation"
      />}
      {SIMPLE_SECTIONS.map((k) =>
        entry.sections.some((s) => s.title === k.title) || (origin && k.title === SectionTitle.ETYMOLOGY) ? (
          <Icon icon={k.icon} intent={k.intent} key={k.title} title={`has ${k.name.toLowerCase()}`} />
        ) : undefined,
      )}
      {inSet && <Icon icon={COORDINATE_KIND.icon} title="has coordinate terms" />}
    </span>
  </span>;
}

function LemmaCell({ entry }: { entry: Entry }) {
  const { tag } = useSite();
  if (entry.script === undefined) return <i>{entry.lemma}</i>;
  return <span className="dual-script">
    <i>{entry.lemma}</i>
    <span lang={tag}>{entry.script}</span>
  </span>;
}

function PartCell({ entry }: { entry: Entry }) {
  const { config } = useData();
  const partTitle = usePartTitle();
  const text = entry.class ? `${entry.part}-${entry.class}` : entry.part;

  if (config.parts[entry.part] !== undefined) {
    return <abbr title={partTitle(entry)}>{text}</abbr>;
  } else {
    return <span>{text}</span>;
  }
}

// Plain anchors with one click handler on the table, because a <Link> reads the location, and every row would render
// again whenever the query in the URL changes.
function useRowClick() {
  const navigate = useNavigate();
  return useCallback(
    (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.altKey || e.ctrlKey || e.shiftKey) return;
      const link = (e.target as Element).closest("a.dictionary-row-link");
      const href = link?.getAttribute("href");
      if (href == null) return;
      e.preventDefault();
      navigate(href);
    },
    [navigate],
  );
}

function DictionaryRow({ entry, origin, inSet }: { entry: Entry } & Generated) {
  return <tr>
    <td>
      <a href={entry.link} className="dictionary-row-link">
        <span>{entry.index}</span>
      </a>
    </td>
    <td>
      <a href={entry.link} className="dictionary-row-link">
        <EnglishCell entry={entry} origin={origin} inSet={inSet} />
      </a>
    </td>
    <td>
      <a href={entry.link} className="dictionary-row-link">
        <LemmaCell entry={entry} />
      </a>
    </td>
    <td>
      <a href={entry.link} className="dictionary-row-link">
        <PartCell entry={entry} />
      </a>
    </td>
    <td className="dictionary-pronunciation">
      <a href={entry.link} className="dictionary-row-link">
        <span>
          <Pronunciation phonemic={entry.phonemic} phonetic={entry.phonetic} />
        </span>
      </a>
    </td>
  </tr>;
}

const RESULT_ROWS = 50;

function DictionaryHead() {
  const { language } = useSite();
  return <thead>
    <tr>
      <th>#</th>
      <th>English</th>
      <th>{language}</th>
      <th>Part</th>
      <th className="dictionary-pronunciation">Pronunciation</th>
    </tr>
  </thead>;
}

export function DictionaryList() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const deferredQuery = useDeferredValue(query);
  const { entries, search, keywords, hasOrigin, config } = useData();

  const rows = useMemo(() => {
    const inSet = new Set(config.coordinates.flatMap((set) => set.members));
    return new Map(
      entries.map((e) => [
        e.hash,
        <DictionaryRow key={e.hash} entry={e} origin={hasOrigin(e)} inSet={inSet.has(e.hash)} />,
      ]),
    );
  }, [entries, hasOrigin, config]);
  const onRowClick = useRowClick();
  const browse = useMemo(
    () => <HTMLTable className="dictionary-table" compact striped interactive onClick={onRowClick}>
      <DictionaryHead />
      <tbody>{entries.map((e) => rows.get(e.hash))}</tbody>
    </HTMLTable>,
    [entries, rows, onRowClick],
  );
  const { entries: results, warnings } = useMemo(() => search(deferredQuery), [search, deferredQuery]);

  // Keyed on the results array, which is new for every query, even one typed again.
  const [limit, setLimit] = useState({ results, rows: RESULT_ROWS });
  const shown = limit.results === results ? limit.rows : RESULT_ROWS;

  // The browse table has no height while hidden, so a scroll position from it would land in the middle of the results.
  const scroll = useRef({ results, browse: 0 });
  useLayoutEffect(() => {
    const previous = scroll.current;
    if (previous.results === results) return;
    if (previous.results === null) previous.browse = window.scrollY;
    previous.results = results;
    window.scrollTo(0, results === null ? previous.browse : 0);
  }, [results]);

  const setQuery = useCallback(
    (value: string) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value === "") next.delete("q");
          else next.set("q", value);
          return next;
        },
        // flushSync keeps the input out of the router's transition, which would make it lag behind typing.
        { replace: true, flushSync: true, preventScrollReset: true },
      ),
    [setParams],
  );

  return <>
    <div className="dictionary-sticky dictionary-sticky-top">
      <InputGroup
        className="dictionary-search"
        type="search"
        placeholder="Search"
        onValueChange={setQuery}
        value={query}
        size="large"
        intent={warnings.length > 0 ? "warning" : undefined}
        rightElement={
          <>
            <SearchHelp keywords={keywords.help} />
            {query !== "" && <Button
              className="dictionary-clear"
              variant="minimal"
              icon="cross"
              intent="danger"
              aria-label="Clear"
              onClick={() => setQuery("")}
            />}
          </>
        }
      />
      {warnings.length > 0 && <ul className="dictionary-warnings">
        {warnings.map((w, i) => <li key={i}>
          <Icon icon="warning-sign" intent="warning" /> <Code>{w.term}</Code> is ignored: {w.message}
        </li>)}
      </ul>}
    </div>

    {/* Hidden rather than unmounted, so clearing the query shows it again without rendering or laying it out. */}
    <div className={results === null ? undefined : "dictionary-hidden"}>{browse}</div>

    {results !== null && <>
      <HTMLTable className="dictionary-table" compact striped interactive onClick={onRowClick}>
        <DictionaryHead />
        <tbody>{results.slice(0, shown).map((e) => rows.get(e.hash))}</tbody>
      </HTMLTable>
      {results.length === 0 && <p className={`${Classes.TEXT_MUTED} dictionary-results-more`}>No entries match.</p>}
      {results.length > shown && <div className="dictionary-results-more">
        <span className={Classes.TEXT_MUTED}>
          Showing {shown} of {plural(results.length, "entry", "entries")}.
        </span>
        <Button
          text={`Show ${Math.min(RESULT_ROWS, results.length - shown)} more`}
          variant="minimal"
          intent="primary"
          onClick={() => setLimit({ results, rows: shown + RESULT_ROWS })}
        />
      </div>}
    </>}

    <UserOnly>
      <div className="dictionary-sticky dictionary-sticky-bottom">
        <AnchorButton to="/new" intent="success" icon="plus" fill>
          Add new entry
        </AnchorButton>
      </div>
    </UserOnly>
  </>;
}
