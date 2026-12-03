import { useData } from "@rymiel/conlang-web-components";

import { scriptMultiUnicode } from "lang/script";

export interface DisplayWord {
  form: string;
  script: string;
  phonetic: string;
}

export function usePopulateDualInfo() {
  const { config: lang } = useData();
  const phonetic = lang.phonetic ?? lang.phonemic;

  return (word: string, markStress = true) => ({
    form: word,
    script: scriptMultiUnicode(word),
    phonetic: phonetic(word, markStress ? { stress: true } : { nostress: true }),
  });
}
