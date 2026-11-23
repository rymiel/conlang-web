import { H4, HTMLTable } from "@blueprintjs/core";
import {
  PartsContent,
  pipelineSyllables,
  SlotValues,
  SyllableContent,
  SyllableSlot,
  useData,
} from "@rymiel/conlang-web-components";
import { FC } from "react";

import { Syllable } from "./word";

function slotValues(syll: Syllable): SlotValues {
  return {
    initial: syll.initial ?? "∅",
    glide: syll.glide ?? "∅",
    vowel: syll.vowel,
    final: syll.final ?? "∅",
    suffix: syll.suffix ?? "∅",
  };
}

function slotMatchName(match: Partial<SlotValues>): string {
  let initial = match.initial ?? "";
  if (match.initial === undefined && match.glide !== undefined) initial = "C";
  const glide = match.glide ?? "";
  const vowel = match.vowel ?? "-";
  let final = match.final ?? "";
  if (match.final === undefined && match.suffix !== undefined) final = "C";
  const suffix = match.suffix === "∅" ? "" : (match.suffix ?? "");
  return `${initial}${glide}${vowel}${final}${suffix}`;
}

const SLOTS: readonly SyllableSlot[] = [
  { key: "initial", name: "Initial", size: 2 },
  { key: "glide", name: "Glide", size: 1 },
  { key: "vowel", name: "Vowel", size: 1 },
  { key: "final", name: "Final", size: 1 },
  { key: "suffix", name: "Suffix", size: 1 },
];

function useSyllables(): { syllables: (phrase: string) => SlotValues[]; voiced: RegExp } {
  const { config } = useData();
  const fromCheck = pipelineSyllables(config);
  if (fromCheck !== null) return { syllables: fromCheck, voiced: config.pipelines.groupRegex("D") ?? /(?!)/ };
  return {
    syllables: (phrase) => config.syllable.syllabifyPhraseFlat(phrase).map(slotValues),
    voiced: new RegExp(config.soundChange.config.groups["D"] ?? "[]"),
  };
}

function SyllableSection() {
  const { syllables } = useSyllables();

  return <SyllableContent slots={SLOTS} syllables={syllables} matchName={slotMatchName} />;
}

function ToneSplitContent() {
  const { entries } = useData();
  const { syllables, voiced } = useSyllables();

  const table = {
    R: { L: 0, H: 0 },
    F: { L: 0, H: 0 },
    N: { L: 0, H: 0 },
  };

  for (const entry of entries) {
    for (const syll of syllables(entry.sol)) {
      let contour: "R" | "F" | "N";
      if (syll.suffix === "ʔ") contour = "R";
      else if (syll.suffix === "s") contour = "F";
      else contour = "N";

      let height: "L" | "H";
      if (voiced.test(syll.initial) || syll.vowel.length === 2) height = "L";
      else height = "H";

      table[contour][height] += 1;
    }
  }

  return <div className="stats-section stats-rhyme">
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

export const STATS_SECTIONS: readonly FC[] = [SyllableSection, PartsContent, ToneSplitContent];
