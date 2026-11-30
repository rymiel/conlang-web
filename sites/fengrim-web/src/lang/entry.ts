import { Entry, GeneratedField } from "@rymiel/conlang-web-components";

import { WordClass } from "./wordClass";

export function generatedFields(entry: Entry): readonly GeneratedField[] {
  return [["wordClass", entry.wordClass === null ? null : WordClass[entry.wordClass]]];
}
