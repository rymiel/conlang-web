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
        if (word.includes("-")) {
          let [prefix, rest] = word.split("-");
          rest = applyKnownStress(rest);
          prefix = LEGACY_SOUND_CHANGE.preUnromanize(prefix);
          rest = LEGACY_SOUND_CHANGE.preUnromanize(rest);
          return `${prefix}‿${rest}`;
        }
        word = applyKnownStress(word);
      }
      return LEGACY_SOUND_CHANGE.preUnromanize(word);
    },
    finalize: (word, flags) => {
      let markStress = stressFlag(flags);
      if (markStress === undefined) {
        if (word.includes("‿")) {
          let [prefix, rest] = word.split("‿");
          prefix = LEGACY_SOUND_CHANGE.syllabify(prefix, false);
          rest = LEGACY_SOUND_CHANGE.syllabify(rest, true);
          return `${prefix}‿${rest}`;
        }
        markStress = true;
      }
      return LEGACY_SOUND_CHANGE.syllabify(word, markStress);
    },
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
