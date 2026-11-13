import { Dialog, DialogBody, H4, HTMLTable, NonIdealState, Spinner, SpinnerSize } from "@blueprintjs/core";
import { useTitle } from "conlang-web-components";
import { Fragment, useContext, useState } from "react";
import { Link } from "react-router-dom";

import { Syllable } from "lang/word";
import { Dictionary, FullEntry } from "providers/dictionary";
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

type SyllMatch = Partial<Syllable>;
const KEYS = ["initial", "glide", "vowel", "final", "suffix"] as const;

function syllMatches(syll: Syllable, match: SyllMatch): boolean {
  for (const key of KEYS) {
    if (match[key] !== undefined && match[key] !== (syll[key] ?? "")) return false;
  }
  return true;
}

function explicitEmpty(s?: string): string {
  return s === "" ? "∅" : (s ?? "");
}

function syllMatchToString(rawMatch: SyllMatch): string {
  const match: SyllMatch = {};
  for (const key of KEYS) {
    match[key] = explicitEmpty(rawMatch[key]);
  }

  let initial = match.initial ?? "";
  if (rawMatch.initial === undefined && rawMatch.glide !== undefined) initial = "C";
  const glide = match.glide ?? "";
  let vowel = match.vowel ?? "";
  if (rawMatch.vowel === undefined) vowel = "-";
  const final = match.final ?? "";
  if (rawMatch.final === undefined && rawMatch.suffix !== undefined) initial = "C";
  const suffix = rawMatch.suffix ?? "";
  return `${initial}${glide}${vowel}${final}${suffix}`;
}

function MatchDialog({ match, close }: { match: SyllMatch | null; close: () => void }) {
  console.log(match);
  const entries = useContext(Dictionary).entries ?? [];
  const config = useContext(LangConfig);

  if (match === null || config === null) return null;

  const matching: Set<FullEntry> = new Set();
  for (const entry of entries) {
    for (const syll of config.syllable.syllabifyPhraseFlat(entry.sol)) {
      if (syllMatches(syll, match)) {
        matching.add(entry);
      }
    }
  }
  const name = syllMatchToString(match);
  return <Dialog isOpen={match !== null} onClose={() => close()} title={<>Matches of {name}</>}>
    <DialogBody>
      <ol>
        {[...matching].map((e) => <li key={e.hash}>
          <Link to={e.link}>*{e.sol}</Link>
        </li>)}
      </ol>
    </DialogBody>
  </Dialog>;
}

function SyllableContent() {
  const { entries } = useContext(Dictionary);
  const config = useContext(LangConfig);
  const [match, setMatch] = useState<SyllMatch | null>(null);

  if (!entries || !config) return <NonIdealState icon={<Spinner size={SpinnerSize.LARGE} />} />;

  const data = config.syllable.config;
  const initialTally = seedTally(data.initial);
  const glideTally = seedTally(data.glide);
  const vowelTally = seedTally(data.vowel);
  const finalTally = seedTally(data.final);
  const suffixTally = seedTally(data.suffix);

  for (const entry of entries) {
    const sylls = config.syllable.syllabify(entry.sol);
    for (const syll of sylls) {
      increment(initialTally, syll.initial ?? "");
      increment(glideTally, syll.glide ?? "");
      increment(vowelTally, syll.vowel);
      increment(finalTally, syll.final ?? "");
      increment(suffixTally, syll.suffix ?? "");
    }
  }

  const tables = [
    [initialTally, "Initial", "initial", 2],
    [glideTally, "Glide", "glide", 1],
    [vowelTally, "Vowel", "vowel", 1],
    [finalTally, "Final", "final", 1],
    [suffixTally, "Suffix", "suffix", 1],
  ] as const;

  return <div className="stats general">
    {tables.map(([tally, name, key, size]) => <Fragment key={name}>
      <div>
        <H4>{name}</H4>

        <HTMLTable compact striped>
          <tbody>
            {columns(
              Object.entries(tally).sort((a, b) => b[1] - a[1]),
              size,
            ).map((chunk, i) => <tr key={i}>
              {chunk.map(([k, v]) => <Fragment key={k}>
                <td>{explicitEmpty(k)}</td>
                <td>
                  <a onClick={() => setMatch({ [key]: k })}>{v}</a>
                </td>
              </Fragment>)}
            </tr>)}
          </tbody>
        </HTMLTable>
      </div>
    </Fragment>)}
    <MatchDialog match={match} close={() => setMatch(null)} />
  </div>;
}

function ToneSplitContent() {
  const { entries } = useContext(Dictionary);
  const config = useContext(LangConfig);

  if (!entries || !config) return <NonIdealState icon={<Spinner size={SpinnerSize.LARGE} />} />;

  const voiced = new RegExp(config.soundChange.config.groups["D"] ?? "[]");
  const table = {
    R: { L: 0, H: 0 },
    F: { L: 0, H: 0 },
    N: { L: 0, H: 0 },
  };

  for (const entry of entries) {
    const sylls = config.syllable.syllabify(entry.sol);
    for (const syll of sylls) {
      let contour: "R" | "F" | "N";
      if (syll.suffix === "ʔ") contour = "R";
      else if (syll.suffix === "s") contour = "F";
      else contour = "N";

      let height: "L" | "H";
      if (voiced.test(syll.initial ?? "") || syll.vowel.length === 2) height = "L";
      else height = "H";

      table[contour][height] += 1;
    }
  }

  return <div className="stats rhyme">
    <div>
      <H4>Tone splits</H4>
      <HTMLTable compact striped>
        <thead>
          <tr>
            <th></th>
            <th>R (ʔ)</th>
            <th>F (s)</th>
            <th>N (∅)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>H</th>
            <td>{table.R.H}</td>
            <td>{table.F.H}</td>
            <td>{table.N.H}</td>
          </tr>
          <tr>
            <th>L</th>
            <td>{table.R.L}</td>
            <td>{table.F.L}</td>
            <td>{table.N.L}</td>
          </tr>
        </tbody>
      </HTMLTable>
    </div>
  </div>;
}

export default function StatsPage() {
  useTitle("Stats");
  return <div className="inter stats-page">
    <SyllableContent />
    <PartsContent />
    <ToneSplitContent />
  </div>;
}
