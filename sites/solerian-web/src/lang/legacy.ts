import { Flags, FullEntry, LangConfigData, LegacyPipelines, SoundChangeInstance } from "@rymiel/conlang-web-components";

import { markStress, Part } from "lang/extra";
import {
  applyNormalize,
  FORM_NAMES,
  formsFromDirect,
  formsFromEntry,
  GenericForms,
  POSS_SUFFIXES,
} from "lang/inflection";

const identity = (word: string) => word;
const words = (entries: readonly FullEntry[]) => entries.flatMap((e) => e.sol.split(" "));

function unnormalized(word: string, part: Part): string[] {
  const { cur, old } = formsFromDirect(word, true, part, identity);
  return [...cur, ...old];
}

function possessives(forms: GenericForms): string[] {
  return (["cur", "old"] as const).flatMap((k) => forms[k].flatMap((f) => POSS_SUFFIXES[k].map((s) => `${f}${s}`)));
}

function normalizeInputs(entries: readonly FullEntry[]): string[] {
  return entries.flatMap((e) => {
    if (e.part === null || !markStress(e)) return [];
    try {
      const [forms] = formsFromEntry(e, e.part, applyNormalize);
      const own = e.ex === undefined ? unnormalized(e.sol, e.part) : [];
      if (e.part === Part.Noun) return [...own, ...possessives(forms)];
      if (e.part === Part.Verb) {
        const gerund = forms.cur[FORM_NAMES[Part.Verb].indexOf("ger")];
        return [
          ...own,
          ...unnormalized(gerund, Part.Noun),
          ...possessives(formsFromDirect(gerund, true, Part.Noun, applyNormalize)),
        ];
      }
      return own;
    } catch {
      return [];
    }
  });
}

export function legacyPipelines({ soundChange, soundChangeHooks }: LangConfigData): LegacyPipelines {
  const { initialize, finalize } = soundChangeHooks;
  const unfinalized = new SoundChangeInstance(soundChange.config, initialize, identity);
  const phonetic = (word: string, flags: Flags) => soundChange.soundChangeWord(word, flags);
  return {
    initialize: { run: initialize },
    finalize: {
      run: finalize,
      inputs: {
        label: "Sound changes before finalize",
        words: (entries) => words(entries).map((w) => unfinalized.soundChangeWord(w)),
      },
    },
    phonemic: { run: (word, flags) => finalize(initialize(word, flags), flags) },
    phonetic: { run: phonetic },
    sound_change: { run: phonetic },
    normalize: { run: applyNormalize, inputs: { label: "Inflected forms", words: normalizeInputs } },
  };
}
