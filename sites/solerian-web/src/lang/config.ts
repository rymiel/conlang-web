import {
  ApiConfig,
  configOrEmpty,
  DEFAULT_SOUND_CHANGE,
  Flags,
  LanguageConfig,
  SoundChangeHooks,
  SoundChangeInstance,
} from "@rymiel/conlang-web-components";

import { scriptMultiUnicode } from "lang/script";
import { LegacySoundChangeConfig, LegacySoundChangeInstance } from "lang/soundChange";

import { applyKnownStress } from "./inflection";

function stressFlag({ markStress, stress, nostress }: Flags): boolean | undefined {
  return markStress ?? (stress ? true : nostress ? false : undefined);
}

export function languageConfig(config: ApiConfig): LanguageConfig {
  const soundChangeHooks: SoundChangeHooks = {
    initialize: (word, flags) => {
      const markStress = stressFlag(flags);
      word = word.toLowerCase();
      if (markStress) {
        word = applyKnownStress(word);
      } else if (markStress === undefined) {
        const host = word.lastIndexOf("-") + 1;
        word = word.slice(0, host).replaceAll("-", "") + applyKnownStress(word.slice(host));
      }
      return LEGACY_SOUND_CHANGE.preUnromanize(word);
    },
    finalize: (word, flags) => LEGACY_SOUND_CHANGE.syllabify(word, stressFlag(flags) ?? true),
  };
  const soundChange = new SoundChangeInstance(
    configOrEmpty(config.sound_change, DEFAULT_SOUND_CHANGE),
    soundChangeHooks.initialize,
    soundChangeHooks.finalize,
  );
  const script = scriptMultiUnicode;
  const hasScript = true;
  return { soundChange, soundChangeHooks, script, hasScript };
}

const LEGACY_SOUND_CHANGE_CONFIG: LegacySoundChangeConfig = {
  vowel: "əaeiouyáéíóúýæÆɐ",
  stress: "áéíóúýƆÆ",
  unromanize: {
    pre: [
      ["a", "ə"],
      ["à", "a"],
      ["ǹ", "ɲ"],
    ],
    post: [
      ["á", "a"],
      ["é", "e"],
      ["í", "i"],
      ["ó", "o"],
      ["ú", "u"],
      ["y", "ɨ"],
      ["ý", "ɨ"],
      ["Æ", "æ"],
      ["ð", "ð̠"],
    ],
  },
  clusters: ["ts", "tɕ", "kʲ"],
};

export const LEGACY_SOUND_CHANGE = new LegacySoundChangeInstance(LEGACY_SOUND_CHANGE_CONFIG);
