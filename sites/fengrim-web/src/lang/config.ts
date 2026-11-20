import {
  ApiConfig,
  configOrEmpty,
  DEFAULT_SOUND_CHANGE,
  LanguageConfig,
  SoundChangeHooks,
  SoundChangeInstance,
} from "@rymiel/conlang-web-components";

import { SyllableConfig, SyllableInstance, syllablesToIPA } from "./word";

const DEFAULT_SYLLABLE: SyllableConfig = { consonant: [], initial: [], vowel: [], final: [], tones: [] };

declare module "@rymiel/conlang-web-components" {
  interface LangConfigFields {
    syllable: SyllableInstance;
  }
}

export function languageConfig(config: ApiConfig): LanguageConfig {
  const syllable = new SyllableInstance(configOrEmpty(config.syllable, DEFAULT_SYLLABLE));
  const soundChangeHooks: SoundChangeHooks = {
    initialize: (word) => syllablesToIPA(syllable.syllabify(word)),
    finalize: (word) => word,
  };
  const soundChange = new SoundChangeInstance(
    configOrEmpty(config.sound_change, DEFAULT_SOUND_CHANGE),
    soundChangeHooks.initialize,
    soundChangeHooks.finalize,
  );
  const script = () => "no script :("; //TODO
  const hasScript = false;
  return { soundChange, soundChangeHooks, syllable, script, hasScript };
}
