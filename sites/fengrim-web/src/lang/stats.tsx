import { H4, HTMLTable } from "@blueprintjs/core";
import { MatchDialog, pipelineSyllables, SlotMatch, useData } from "@rymiel/conlang-web-components";
import React, { FC, useState } from "react";

import { Rhyme, useRhymes } from "./rhyme";

const NO_TONE = "";

function sortedValues(values: Iterable<string>): string[] {
  return [...new Set(values)].sort((a, b) => Number(a === "∅") - Number(b === "∅") || (a < b ? -1 : a > b ? 1 : 0));
}

function RhymeCell({ className, value, onClick }: { className?: string; value: number; onClick: () => void }) {
  const empty = value == 0 ? "rhyme-empty" : "";
  return <td className={`${className} ${empty}`}>{value == 0 ? "-" : <a onClick={() => onClick()}>{value}</a>}</td>;
}

type Table = Record<string, Record<string, Record<string, number>>>;
interface RhymeBodyProps {
  vowels: string[];
  tones: string[];
  finals: string[];
  table: Table;
  popup: (match: SlotMatch) => void;
}
type RhymeBody = React.FC<RhymeBodyProps>;
interface RhymeBaseProps {
  body: RhymeBody;
  title: string;
  init: (table: Table, rhyme: Rhyme) => void;
}
function RhymeBase({ body: Body, title, init }: RhymeBaseProps) {
  const rhymes = useRhymes();
  const { config } = useData();
  const [match, setMatch] = useState<SlotMatch | null>(null);

  const vowels = sortedValues(rhymes.map((r) => r.vowel));
  const finals = sortedValues([...rhymes.map((r) => r.final), "∅"]);
  const tones = sortedValues(rhymes.map((r) => r.tone));
  const table: Record<string, Record<string, Record<string, number>>> = {};
  for (const v of vowels) {
    table[v] = table[v] ?? {};
    for (const t of [...tones, NO_TONE]) {
      table[v][t] = table[v][t] ?? {};
      for (const f of finals) {
        table[v][t][f] = 0;
      }
    }
  }

  for (const r of rhymes) {
    init(table, r);
  }

  return <div className="stats-section stats-rhyme">
    <div>
      <H4>{title}</H4>
      <Body table={table} vowels={vowels} tones={tones} finals={finals} popup={setMatch} />
    </div>
    <MatchDialog match={match} close={() => setMatch(null)} syllables={pipelineSyllables(config)} grouped />
  </div>;
}

const DefaultRhymeBody: RhymeBody = ({ vowels, finals, tones, table, popup }: RhymeBodyProps) => {
  return <HTMLTable compact striped>
    <thead>
      <tr>
        <th colSpan={2} className="rhyme-divider"></th>
        {finals.map((f) => <th key={f}>-{f}</th>)}
      </tr>
    </thead>
    <tbody>
      {vowels.map((v) =>
        tones.map((t, ti) => {
          const groupEnd = ti == tones.length - 1 ? "rhyme-group-end" : "";
          return <tr key={`${v}-${t}`}>
            {ti == 0 && <th className="rhyme-group-end" rowSpan={tones.length}>
              {v}
            </th>}
            <th className={`rhyme-divider ${groupEnd}`}>{t}</th>
            {finals.map((f) => <RhymeCell
              className={groupEnd}
              key={f}
              value={table[v][t][f]}
              onClick={() => popup({ vowel: v, tone: t, final: f })}
            />)}
          </tr>;
        }),
      )}
    </tbody>
  </HTMLTable>;
};

const NoToneRhymeBody: RhymeBody = ({ vowels, finals, table, popup }: RhymeBodyProps) => {
  return <HTMLTable compact striped>
    <thead>
      <tr>
        <th></th>
        {finals.map((f) => <th key={f}>-{f}</th>)}
      </tr>
    </thead>
    <tbody>
      {vowels.map((v) => <tr key={v}>
        <th>{v}</th>
        {finals.map((f) => <RhymeCell
          key={f}
          value={table[v][NO_TONE][f]}
          onClick={() => popup({ vowel: v, final: f })}
        />)}
      </tr>)}
    </tbody>
  </HTMLTable>;
};

function RhymeContent() {
  return <RhymeBase
    title="Rhymes"
    body={DefaultRhymeBody}
    init={(table, r) => {
      table[r.vowel][r.tone][r.final] += 1;
    }}
  />;
}
function NoToneRhymeContent() {
  return <RhymeBase
    title="Rhymes without tones"
    body={NoToneRhymeBody}
    init={(table, r) => {
      table[r.vowel][NO_TONE][r.final] += 1;
    }}
  />;
}

export const STATS_SECTIONS: readonly FC[] = [RhymeContent, NoToneRhymeContent];
