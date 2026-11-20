import { LangConfigData, LegacyPipelines } from "@rymiel/conlang-web-components";

export function legacyPipelines({ soundChange, soundChangeHooks }: LangConfigData): LegacyPipelines {
  return {
    phonemic: { run: soundChangeHooks.initialize },
    sound_change: { run: (word, flags) => soundChange.soundChangeWord(word, flags) },
  };
}
