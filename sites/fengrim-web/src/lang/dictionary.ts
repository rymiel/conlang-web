import { ApiWord, DerivedFields } from "@rymiel/conlang-web-components";

import { Part, partOfExtra } from "./extra";

declare module "@rymiel/conlang-web-components" {
  interface LangEntryFields {
    part: Part | null;
  }
}

function displayWord({ extra, sol }: { extra: string; sol: string }): string {
  if (extra === "root") {
    return `√${sol}`;
  } else {
    return sol;
  }
}

export function deriveFields(word: ApiWord): DerivedFields {
  const part = partOfExtra(word.extra);
  const disp = displayWord(word);
  return { part, disp };
}
