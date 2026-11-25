import { Button, Classes, Code, HTMLTable, Icon, InputGroup } from "@blueprintjs/core";
import {
  MouseEvent,
  ReactNode,
  useCallback,
  useDeferredValue,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { Meaning } from "../dictionary";
import { useData, useSite } from "../site/context";
import { useSearch, useSearchKeywords } from "../site/search";
import { FullEntry } from "../site/types";
import { AnchorButton } from "./button";
import { SearchHelp } from "./searchHelp";
import { Phonetic } from "./transcription";
import UserOnly from "./UserOnly";

type DictionaryRowKey = "index" | "eng" | "trans" | "part" | "phonetic";
export type DictionaryRowValues = {
  readonly [K in DictionaryRowKey]: ReactNode;
};
interface DictionaryRowProps extends DictionaryRowValues {
  entry: FullEntry;
}

export type RowRenderer = (entry: FullEntry) => Partial<DictionaryRowValues>;

export function Meanings({ meanings }: { meanings: Meaning[] }) {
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

export function PartCell({ entry }: { entry: FullEntry }) {
  const { config } = useData();
  const name = config.parts[entry.part];
  const text = entry.class ? `${entry.part}-${entry.class}` : entry.part;

  if (name) {
    return <abbr title={name.replace("%", entry.class ?? "")}>{text}</abbr>;
  } else {
    return <span>{text}</span>;
  }
}

function defaultRowValues(e: FullEntry): DictionaryRowValues {
  return {
    index: <span>{e.index}</span>,
    eng: <span>
      <Meanings meanings={e.meanings} />
    </span>,
    trans: <i>{e.disp}</i>,
    part: <PartCell entry={e} />,
    phonetic: <span>
      <Phonetic>{e.phonetic}</Phonetic>
    </span>,
  };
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

function DictionaryRow({ entry, index, eng, trans, part, phonetic }: DictionaryRowProps) {
  return <tr>
    <td>
      <a href={entry.link} className="dictionary-row-link">
        {index}
      </a>
    </td>
    <td>
      <a href={entry.link} className="dictionary-row-link">
        {eng}
      </a>
    </td>
    <td>
      <a href={entry.link} className="dictionary-row-link">
        {trans}
      </a>
    </td>
    <td>
      <a href={entry.link} className="dictionary-row-link">
        {part}
      </a>
    </td>
    <td className="dictionary-pronunciation">
      <a href={entry.link} className="dictionary-row-link">
        {phonetic}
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

function plural(n: number): string {
  return n === 1 ? "1 entry" : `${n} entries`;
}

interface DictionaryListProps {
  entries: readonly FullEntry[];
  row: RowRenderer;
}
export function DictionaryList({ entries, row }: DictionaryListProps) {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const deferredQuery = useDeferredValue(query);
  const search = useSearch(entries);
  const keywords = useSearchKeywords(entries);

  const rows = useMemo(
    () =>
      new Map(
        entries.map((e) => [e.hash, <DictionaryRow key={e.hash} entry={e} {...defaultRowValues(e)} {...row(e)} />]),
      ),
    [entries, row],
  );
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

  const handleSearchContainer = useCallback((ref: HTMLDivElement | null) => {
    if (ref === null) return;
    ref.style.top = document.querySelector("header")?.getBoundingClientRect().height + "px";
  }, []);

  const handleAddButton = useCallback((ref: HTMLDivElement | null) => {
    if (ref === null) return;
    ref.style.bottom = document.querySelector("footer")?.getBoundingClientRect().height + "px";
  }, []);

  return <>
    <div className="dictionary-sticky" ref={handleSearchContainer}>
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
          Showing {shown} of {plural(results.length)}.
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
      <div className="dictionary-sticky" ref={handleAddButton}>
        <AnchorButton to="/new" intent="success" icon="plus" fill>
          Add new entry
        </AnchorButton>
      </div>
    </UserOnly>
  </>;
}
