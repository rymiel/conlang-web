import { H4, HTMLTable } from "@blueprintjs/core";
import { BasicWord, pipelineSyllables, SlotValues, useData } from "@rymiel/conlang-web-components";
import { FC } from "react";

function useSyllables(): { syllables: (word: BasicWord) => SlotValues[]; voiced: RegExp } {
  const { config } = useData();
  return { syllables: pipelineSyllables(config), voiced: config.pipelines.groupRegex("D") ?? /(?!)/ };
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
    for (const syll of syllables(entry)) {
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

export const STATS_SECTIONS: readonly FC[] = [ToneSplitContent];
