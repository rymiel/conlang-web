import { EditField, GeneratedField } from "common/types";
import { FullEntry } from "providers/dictionary";

import { Modern } from "./modern";

export function generatedFields(entry: FullEntry): readonly GeneratedField[] {
  return [["mod", Modern[entry.mod]]];
}

export const EXTRA_EDIT_FIELDS: readonly EditField[] = [["ex", "Fengrim ID"]];
