import { LangConfigData, LegacyPipelines } from "@rymiel/conlang-web-components";

export function legacyPipelines({ soundChange, soundChangeHooks }: LangConfigData): LegacyPipelines {
  return {
    phonemic: { run: soundChangeHooks.initialize },
    phonetic: { run: (word, flags) => soundChange.soundChangeWord(word, flags) },
    sound_change: { run: (word, flags) => soundChange.soundChangeWord(word, flags) },
  };
}
