import { ApiWord, DerivedFields, LangConfigData } from "@rymiel/conlang-web-components";

import { AnyPattern, determinePattern, markStress, Part, partOfExtra } from "lang/extra";
import { scriptMultiUnicode } from "lang/script";

declare module "@rymiel/conlang-web-components" {
  interface LangEntryFields {
    part: Part | null;
    class: AnyPattern | null;
    script: string;
  }
}

export function deriveFields(lang: LangConfigData, word: ApiWord): DerivedFields {
  const part = partOfExtra(word.extra);
  let cls: AnyPattern | null = null;
  if (part !== null) {
    cls = word.ex !== undefined ? "X" : (determinePattern(word.sol, part) ?? "?");
  }
  const script = scriptMultiUnicode(word.sol);
  const flags = markStress(word) ? { stress: true } : { nostress: true };
  const phonemic = lang.phonemic(word.sol, flags);
  const phonetic = lang.phonetic(word.sol, flags);
  const disp = word.sol;
  return { part, class: cls, script, phonetic, disp, phonemic };
}
