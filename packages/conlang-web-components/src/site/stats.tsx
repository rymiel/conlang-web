import { Dialog, DialogBody, H4, HTMLTable } from "@blueprintjs/core";
import { Fragment, useMemo, useState } from "react";

import { Flags } from "../lang/pipeline/run";
import { phraseConvert } from "../lang/word";
import { useData } from "./context";
import { WordLink } from "./display";
import { BasicWord, Entry, LangConfigData, LangData, SlotValues } from "./types";

const SYLLABLE_CHECK = "syllables";
export const MISSING_PART = "∅";
const MULTI_WORD = /[\s_]/;

/** The entries the lexicon's counts are made from: one per conversion group, without obsolete words or phrases. */
export function lexiconEntries({ entries, conversions }: Pick<LangData, "entries" | "conversions">): Entry[] {
  return entries.filter((e) => e.obsolete !== true && conversions.root(e) === e && !MULTI_WORD.test(e.lemma));
}

export function increment(m: Record<string, number>, k: string): Record<string, number> {
  m[k] = (m[k] ?? 0) + 1;
  return m;
}

/** The syllables of one word, with `∅` for a missing part. */
export function wordSyllables({ pipelines }: LangConfigData): (word: string, flags: Flags) => SlotValues[] {
  if (pipelines.checks.get(SYLLABLE_CHECK)?.kind !== "syllable") return () => [];
  return (word, flags) => {
    let syllables: SlotValues[];
    try {
      syllables = pipelines.syllables(SYLLABLE_CHECK, word, flags);
    } catch {
      return [];
    }
    return syllables.map((s) =>
      Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v === "" ? MISSING_PART : v])),
    );
  };
}

/** The syllables of a word's lemma, each word of it run with the part's flags. */
export function pipelineSyllables(config: LangConfigData): (word: BasicWord) => SlotValues[] {
  const syllables = wordSyllables(config);
  return ({ lemma, part }) => {
    const flags = config.pipelines.partFlags(part);
    return phraseConvert(lemma, (word) => syllables(word, flags)).flat();
  };
}

export function columns<T>(arr: T[], n: number): T[][] {
  const result: T[][] = [];
  const rows = Math.ceil(arr.length / n);
  for (let row = 0; row < rows; row++) {
    const tuple: T[] = [];
    for (let i = row; i < arr.length; i += rows) {
      tuple.push(arr[i]);
    }
    result.push(tuple);
  }
  return result;
}

export function PartsContent() {
  const { entries } = useData();

  const partTally: Record<string, number> = {};

  for (const e of entries) {
    increment(partTally, e.part);
  }

  return <div className="stats-section stats-general">
    <div>
      <H4>Parts</H4>
      <HTMLTable compact striped>
        <tbody>
          {Object.keys(partTally)
            .sort()
            .map((i) => <tr key={i}>
              <td>{i}</td>
              <td>{partTally[i]}</td>
            </tr>)}
        </tbody>
        <tfoot>
          <tr>
            <td>Total</td>
            <td>{entries.length}</td>
          </tr>
        </tfoot>
      </HTMLTable>
    </div>
  </div>;
}

export type SlotMatch = Partial<SlotValues>;

const ROWS_PER_COLUMN = 16;

function slotMatches(values: SlotValues, match: SlotMatch): boolean {
  return Object.entries(match).every(([key, value]) => value === undefined || values[key] === value);
}

function describeMatch(match: SlotMatch): string {
  return Object.entries(match)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key} ${value}`)
    .join(", ");
}

function matchGroups(
  entries: readonly Entry[],
  syllables: (word: BasicWord) => readonly SlotValues[],
  match: SlotMatch,
  grouped: boolean,
): [label: string, entries: Entry[]][] {
  const groups = new Map<string, Set<Entry>>();
  for (const entry of entries) {
    for (const syll of syllables(entry)) {
      if (!slotMatches(syll, match)) continue;
      const rest = Object.fromEntries(Object.entries(syll).filter(([key]) => match[key] === undefined));
      const label = grouped ? describeMatch(rest) : "";
      const group = groups.get(label) ?? new Set();
      groups.set(label, group.add(entry));
    }
  }
  return [...groups]
    .map(([label, group]): [string, Entry[]] => [label, [...group]])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function EntryList({ entries }: { entries: readonly Entry[] }) {
  return entries.map((e) => <li key={e.hash}>
    <WordLink entry={e} />
  </li>);
}

/** The words with a syllable that matches, optionally grouped by the slots the match leaves open. */
export function MatchDialog({
  match,
  close,
  syllables,
  entries: only,
  grouped = false,
}: {
  match: SlotMatch | null;
  close: () => void;
  syllables: (word: BasicWord) => readonly SlotValues[];
  /** The words to search, by default every entry. */
  entries?: readonly Entry[];
  grouped?: boolean;
}) {
  const data = useData();
  const entries = only ?? data.entries;

  if (match === null) return null;

  const groups = matchGroups(entries, syllables, match, grouped);
  return <Dialog isOpen={match !== null} onClose={() => close()} title={<>Matches of {describeMatch(match)}</>}>
    <DialogBody>
      <ol>
        {grouped
          ? groups.map(([label, group]) => <li key={label}>
              {label}
              <ul>
                <EntryList entries={group} />
              </ul>
            </li>)
          : groups.map(([label, group]) => <EntryList key={label} entries={group} />)}
      </ol>
    </DialogBody>
  </Dialog>;
}

export function syllableParts(config: LangConfigData): readonly string[] | null {
  const check = config.pipelines.checks.get(SYLLABLE_CHECK);
  return check?.kind === "syllable" ? check.parts : null;
}

export const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export function SyllableSection() {
  const data = useData();
  const { config } = data;
  const [match, setMatch] = useState<SlotMatch | null>(null);
  const entries = useMemo(() => lexiconEntries(data), [data]);
  const slots = syllableParts(config);
  if (slots === null) return null;

  const syllables = pipelineSyllables(config);
  const tallies = slots.map((): Record<string, number> => ({}));
  for (const entry of entries) {
    for (const syll of syllables(entry)) {
      slots.forEach((slot, i) => increment(tallies[i], syll[slot]));
    }
  }

  return <div className="stats-section stats-general">
    {slots.map((slot, i) => {
      const values = Object.entries(tallies[i]).sort((a, b) => b[1] - a[1]);
      return <div key={slot}>
        <H4>{capitalize(slot)}</H4>

        <HTMLTable compact striped>
          <tbody>
            {columns(values, Math.max(1, Math.ceil(values.length / ROWS_PER_COLUMN))).map((chunk, j) => <tr key={j}>
              {chunk.map(([k, v]) => <Fragment key={k}>
                <td>{k}</td>
                <td>
                  <a onClick={() => setMatch({ [slot]: k })}>{v}</a>
                </td>
              </Fragment>)}
            </tr>)}
          </tbody>
        </HTMLTable>
      </div>;
    })}
    <MatchDialog match={match} close={() => setMatch(null)} syllables={syllables} entries={entries} />
  </div>;
}
