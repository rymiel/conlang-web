import { FullEntry, LangConfigData, LegacyPipelines } from "@rymiel/conlang-web-components";

import { romanize } from "lang/romanize";

const words = (entries: readonly FullEntry[]) => entries.flatMap((e) => e.sol.split(" "));

export function legacyPipelines({ soundChange, soundChangeHooks }: LangConfigData): LegacyPipelines {
  return {
    phonemic: { run: soundChangeHooks.initialize },
    phonetic: { run: (word, flags) => soundChange.soundChangeWord(word, flags) },
    sound_change: { run: (word, flags) => soundChange.soundChangeWord(word, flags) },
    romanize: {
      run: romanize,
      inputs: {
        label: "Old sound_change output",
        words: (entries) => words(entries).map((w) => soundChange.soundChangeWord(w)),
      },
    },
  };
}
