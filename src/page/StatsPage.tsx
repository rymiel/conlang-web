import { H4, HTMLTable, NonIdealState, Spinner, SpinnerSize } from "@blueprintjs/core";
import { useTitle } from "conlang-web-components";
import { Fragment, useContext } from "react";

import { Dictionary } from "providers/dictionary";
import { LangConfig } from "providers/langConfig";

function increment(m: Record<string, number>, k: string): Record<string, number> {
  m[k] = (m[k] ?? 0) + 1;
  return m;
}

function PartsContent() {
  const { entries } = useContext(Dictionary);

  if (!entries) return <NonIdealState icon={<Spinner size={SpinnerSize.LARGE} />} />;

  const extraTally: Record<string, number> = {};

  for (const e of entries) {
    increment(extraTally, e.extra);
  }

  return <div className="stats general">
    <div>
      <H4>Parts</H4>
      <HTMLTable compact striped>
        <tbody>
          {Object.keys(extraTally)
            .sort()
            .map((i) => <tr key={i}>
              <td>{i}</td>
              <td>{extraTally[i]}</td>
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

function seedTally(keys: readonly string[]): Record<string, number> {
  const obj: Record<string, number> = {};
  for (const k of keys) {
    obj[k] = 0;
  }
  return obj;
}

function columns<T>(arr: T[], n: number): T[][] {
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

function SyllableContent() {
  const { entries } = useContext(Dictionary);
  const config = useContext(LangConfig);

  if (!entries || !config) return <NonIdealState icon={<Spinner size={SpinnerSize.LARGE} />} />;

  const data = config.syllable.config;
  const initialTally = seedTally(data.initial);
  const glideTally = seedTally(data.glide);
  const vowelTally = seedTally(data.vowel);
  const finalTally = seedTally(data.final);
  const suffixTally = seedTally(data.suffix);

  for (const entry of entries) {
    const sylls = config.syllable.syllabify(entry.sol);
      console.log(entry.sol, sylls);
    for (const syll of sylls) {
      increment(initialTally, syll.initial ?? "∅");
      increment(glideTally, syll.glide ?? "∅");
      increment(vowelTally, syll.vowel);
      increment(finalTally, syll.final ?? "∅");
      increment(suffixTally, syll.suffix ?? "∅");
    }
  }

  const tables = [
    [initialTally, "Initial", 2],
    [glideTally, "Glide", 1],
    [vowelTally, "Vowel", 1],
    [finalTally, "Final", 1],
    [suffixTally, "Suffix", 1],
  ] as const;

  return <div className="stats general">
    {tables.map(([tally, name, size]) => <Fragment key={name}>
      <div>
        <H4>{name}</H4>

        <HTMLTable compact striped>
          <tbody>
            {columns(
              Object.entries(tally).sort((a, b) => b[1] - a[1]),
              size,
            ).map((chunk, i) => <tr key={i}>
              {chunk.map(([k, v]) => <Fragment key={k}>
                <td>{k}</td>
                <td>{v}</td>
              </Fragment>)}
            </tr>)}
          </tbody>
        </HTMLTable>
      </div>
    </Fragment>)}
  </div>;
}

export default function StatsPage() {
  useTitle("Stats");
  return <div className="inter stats-page">
    <SyllableContent />
    <PartsContent />
  </div>;
}
