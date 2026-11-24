import { FullEntry, GeneratedField } from "@rymiel/conlang-web-components";

import { WordClass } from "./wordClass";

export function generatedFields(entry: FullEntry): readonly GeneratedField[] {
  return [["wordClass", entry.wordClass === null ? null : WordClass[entry.wordClass]]];
}
