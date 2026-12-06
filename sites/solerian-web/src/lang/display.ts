import { useData } from "@rymiel/conlang-web-components";

import { scriptMultiUnicode } from "lang/script";

export interface DisplayWord {
  form: string;
  script: string;
  phonemic: string;
  phonetic: string | undefined;
}

/** A form's script and transcriptions, with the flags of `part`. */
export function usePopulateDualInfo(part: string) {
  const { config: lang } = useData();
  const flags = lang.pipelines.partFlags(part);

  return (word: string): DisplayWord => {
    return {
      form: word,
      script: scriptMultiUnicode(word),
      phonemic: lang.phonemic(word, flags),
      phonetic: lang.phonetic?.(word, flags),
    };
  };
}
