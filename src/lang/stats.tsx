import { H4, HTMLTable, NonIdealState, Spinner, SpinnerSize } from "@blueprintjs/core";
import { FC, useContext } from "react";

import { PartsContent, SyllableContent } from "common/stats";
import { SlotValues, SyllableSlot } from "common/types";
import { Dictionary } from "providers/dictionary";
import { LangConfig } from "providers/langConfig";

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

function SyllableSection() {
  const config = useContext(LangConfig);

  if (!config) return <NonIdealState icon={<Spinner size={SpinnerSize.LARGE} />} />;

  const data = config.syllable.config;
  const slots: readonly SyllableSlot[] = [
    { key: "initial", name: "Initial", size: 2, values: data.initial },
    { key: "glide", name: "Glide", size: 1, values: data.glide },
    { key: "vowel", name: "Vowel", size: 1, values: data.vowel },
    { key: "final", name: "Final", size: 1, values: data.final },
    { key: "suffix", name: "Suffix", size: 1, values: data.suffix },
  ];
  const syllables = (word: string) => config.syllable.syllabifyPhraseFlat(word).map(slotValues);

  return <SyllableContent slots={slots} syllables={syllables} matchName={slotMatchName} />;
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

export const STATS_SECTIONS: readonly FC[] = [SyllableSection, PartsContent, ToneSplitContent];
