import { useData } from "@rymiel/conlang-web-components";

import { scriptMultiUnicode } from "lang/script";

export interface DisplayWord {
  form: string;
  script: string;
  phonemic: string;
  phonetic: string | undefined;
}

export function usePopulateDualInfo() {
  const { config: lang } = useData();

  return (word: string, markStress = true): DisplayWord => {
    const flags = markStress ? { stress: true } : { nostress: true };
    return {
      form: word,
      script: scriptMultiUnicode(word),
      phonemic: lang.phonemic(word, flags),
      phonetic: lang.phonetic?.(word, flags),
    };
  };
}
